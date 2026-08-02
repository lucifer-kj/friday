"""
Shared plan-mode helpers for REST and WebSocket entrypoints.
"""
from __future__ import annotations

import asyncio
import json
import logging
from typing import Any, Awaitable, Callable, Optional

import ack_layer
import checkpoint_rules
import intent_router
import memory
import stream_engine

logger = logging.getLogger(__name__)

CheckpointCallback = Callable[[dict, dict, int], Awaitable[None] | None]


def find_awaiting_checkpoint_task(task_id: Optional[int] = None) -> Optional[dict]:
    tasks = memory.get_active_tasks()
    awaiting = [t for t in tasks if t.get("status") == "awaiting_confirmation"]
    if not awaiting:
        return None
    if task_id is not None:
        return next(
            (t for t in awaiting if t.get("id") == task_id or t.get("task_id") == task_id),
            None,
        )
    return awaiting[0]


def is_voice_checkpoint_confirm(prompt: str) -> bool:
    conf_words = ["confirm", "proceed", "yes", "go ahead", "do it", "approved", "you have my confirmation"]
    return any(w in prompt.lower() for w in conf_words)


async def handle_checkpoint_decision(
    *,
    task_id: int,
    approved: bool,
    tier: Optional[str] = None,
    on_followup=None,
    on_checkpoint: Optional[CheckpointCallback] = None,
) -> dict[str, Any]:
    task = find_awaiting_checkpoint_task(task_id)
    if not task or task.get("status") != "awaiting_confirmation":
        return {"ok": False, "error": "No task awaiting confirmation.", "task_id": task_id}

    tid = task.get("id") or task.get("task_id")
    if not approved:
        stream_engine.cancel_plan_task_at_checkpoint(tid)
        return {
            "ok": True,
            "task_id": tid,
            "status": "cancelled",
            "reply": f"Cancelled. Task #{tid} will not execute the pending action.",
        }

    asyncio.create_task(
        stream_engine.resume_plan_task_after_checkpoint(
            tid,
            tier=tier,
            on_followup=on_followup,
            on_checkpoint=on_checkpoint,
        )
    )
    return {
        "ok": True,
        "task_id": tid,
        "status": "in_progress",
        "reply": f"Confirmed. Resuming task #{tid} and executing the approved action.",
    }


def build_plan_mode_context(prompt_text: str) -> dict[str, Any]:
    steps = stream_engine.generate_plan_steps(prompt_text)
    exec_class = intent_router.classify_execution_mode(prompt_text)
    action_type = "external_irreversible" if exec_class.get("is_irreversible") else "read_only_internal"
    eval_res = checkpoint_rules.evaluate_checkpoint_rules(prompt_text, action_type=action_type)
    checkpoint_json_str = json.dumps(eval_res) if eval_res.get("requires_checkpoint") else None

    has_web = intent_router.should_web_search(prompt_text)
    is_bulk = "bulk" in prompt_text.lower() or "clients" in prompt_text.lower()
    tier = ack_layer.estimate_duration_tier(
        steps=steps, has_web_search=has_web, is_bulk=is_bulk, prompt=prompt_text
    )
    entity_name = ack_layer.extract_entity_name(prompt_text)
    ack_phrase = ack_layer.select_ack(tier=tier, entity_name=entity_name)

    return {
        "steps": steps,
        "exec_class": exec_class,
        "eval_res": eval_res,
        "checkpoint_json_str": checkpoint_json_str,
        "tier": tier,
        "ack_phrase": ack_phrase,
    }
