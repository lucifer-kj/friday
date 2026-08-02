#!/usr/bin/env python3
"""
n8n_bridge.py
Fire-and-forget async webhook bridge to external n8n instance.
FastAPI never awaits the response. Log the transmission only.
"""
import os
import json
import time
import asyncio
import logging
import httpx

logger = logging.getLogger(__name__)

N8N_WEBHOOK_URL = os.environ.get("N8N_WEBHOOK_URL", "")  # Set in .env


def format_plan_action_payload(task_id: int, step: dict, prompt: str) -> dict:
    """Structured payload for approved irreversible plan steps."""
    return {
        "source": "friday-engine",
        "event": "plan_action_approved",
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "payload": {
            "task_id": task_id,
            "step_id": step.get("step_id"),
            "step_title": step.get("title", ""),
            "user_prompt": prompt,
            "action_type": step.get("action_type", "external_irreversible"),
            "approved": True,
        },
    }


def format_task_payload(task: dict) -> dict:
    """Convert a Friday task dict into a structured n8n-compatible JSON payload."""
    return {
        "source": "friday-engine",
        "event": "task_created",
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "payload": {
            "task_id": task.get("id"),
            "title": task.get("title", ""),
            "priority": task.get("priority", 1),
            "due_date": task.get("due_date"),
            "status": task.get("status", "pending"),
        },
    }


async def _post(payload: dict) -> None:
    """Internal async POST — runs detached, never awaited by caller.
    Retries once on 5xx with a 2-second backoff."""
    if not N8N_WEBHOOK_URL:
        logger.debug("N8N_WEBHOOK_URL not configured — skipping webhook.")
        return

    max_attempts = 2
    for attempt in range(max_attempts):
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                r = await client.post(
                    N8N_WEBHOOK_URL,
                    json=payload,
                    headers={"Content-Type": "application/json"},
                )
                if r.status_code >= 500 and attempt < max_attempts - 1:
                    logger.warning(f"n8n webhook returned {r.status_code}, retrying in 2s...")
                    await asyncio.sleep(2.0)
                    continue
                logger.info(f"Webhook fired → {N8N_WEBHOOK_URL} | Status: {r.status_code}")
                return
        except Exception as e:
            logger.warning(f"Webhook error (non-fatal, attempt {attempt + 1}): {e}")
            if attempt < max_attempts - 1:
                await asyncio.sleep(2.0)


def fire_n8n_webhook(payload: dict) -> None:
    """
    Fire-and-forget. Creates an asyncio task that runs in background.
    Caller must NOT await this. It self-destructs after completion.
    """
    logger.info(f"Firing task webhook: {json.dumps(payload.get('payload', {}))}")
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(_post(payload))
    except RuntimeError:
        # No running event loop (e.g., during testing) — safe to skip
        logger.debug("No event loop — webhook skipped.")
