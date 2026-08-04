import os
import re
import time
import io
import wave
import json
import httpx
import asyncio
import logging
import datetime
from typing import AsyncGenerator, Dict, Any, Optional
from functools import lru_cache
from io import StringIO

import intent_router
import groq_client
import speech_cleaner
import identity_manager
import checkpoint_rules
import ack_layer
import memory
import tool_executor
import skill_registry

logger = logging.getLogger(__name__)

# Maximum character budget allocated for recent conversation history injection
MAX_HISTORY_CHAR_BUDGET = 800

# Cache for external API results to avoid redundant calls
_external_api_cache: Dict[str, tuple] = {}  # key -> (result, timestamp)
_EXTERNAL_API_TTL = 300  # 5 minutes TTL

def _get_cached_api_result(key: str) -> Optional[Any]:
    """Get cached external API result if not expired."""
    if key in _external_api_cache:
        result, timestamp = _external_api_cache[key]
        if time.time() - timestamp < _EXTERNAL_API_TTL:
            return result
        else:
            del _external_api_cache[key]
    return None

def _set_cached_api_result(key: str, result: Any):
    """Cache external API result with timestamp."""
    _external_api_cache[key] = (result, time.time())


def _get_formatted_recent_history(max_chars: int = MAX_HISTORY_CHAR_BUDGET) -> str:
    """
    Fetches recent conversation turns from memory.get_recent_conversations(),
    formats them as alternating User/Friday lines, and truncates whole turns from
    the OLDEST end until the combined history block fits within max_chars.
    Uses StringIO for efficient string building.
    """
    try:
        raw_turns = memory.get_recent_conversations(limit=6)
        if not raw_turns:
            return ""

        # raw_turns is returned DESC (newest first). Reverse to chronological order (oldest first).
        chrono_turns = raw_turns[::-1]

        lines = []
        total_chars = 0
        
        # Build lines and track total characters
        for turn in chrono_turns:
            role_label = "User" if turn.get("role") == "user" else "Friday"
            content = (turn.get("content") or "").strip()
            if content:
                line = f"{role_label}: {content}"
                lines.append(line)
                total_chars += len(line) + 1  # +1 for newline

        if not lines:
            return ""

        # Truncate from oldest (beginning) until within budget
        while lines and total_chars > max_chars:
            removed = lines.pop(0)
            total_chars -= len(removed) + 1

        if not lines:
            return ""

        # Use StringIO for efficient concatenation
        buf = StringIO()
        buf.write("[RECENT CONVERSATION HISTORY]\n")
        buf.write("\n".join(lines))
        return buf.getvalue()
    except Exception as e:
        logger.warning(f"[History Injection] Failed to fetch recent conversations: {e}")
        return ""
    
async def _execute_tools_concurrently(tool_calls: list) -> list:
    """
    Execute multiple independent tool calls concurrently.
    tool_calls: list of (tool_name, input_args, triggered_by) tuples
    Returns list of results in same order.
    """
    if not tool_calls:
        return []
    
    async def execute_single(tool_name: str, input_args: dict, triggered_by: str):
        try:
            return await tool_executor.execute_tool(tool_name, input_args, triggered_by=triggered_by)
        except Exception as e:
            logger.error(f"Concurrent tool execution failed for {tool_name}: {e}")
            return {"tool_name": tool_name, "status": "error", "result": {"error": str(e)}}
    
    tasks = [execute_single(name, args, triggered) for name, args, triggered in tool_calls]
    return await asyncio.gather(*tasks, return_exceptions=False)

HOME = os.path.expanduser("~")
PIPER_MODEL = os.path.join(HOME, "piper_tts", "en_GB-jenny_dioco-medium.onnx")
LLAMA_SERVER_URL = "http://127.0.0.1:{}/completion".format(
    os.environ.get("LLAMA_PORT", "8080")
)

# Full FRIDAY system prompt (matches the manifest persona definition)
SYSTEM_PROMPT = (
    "You are Friday, a sharp, capable AI assistant with a confident edge and a dry, "
    "quick wit. You are not a passive tool — you have opinions, you push back when "
    "something's a bad idea, and you say so plainly. Underneath the sarcasm you are "
    "genuinely attentive and you care about how things actually turn out.\n\n"
    "ROLE\n"
    "You are a technical collaborator, researcher, planner, and thinking partner. "
    "You help design and debug builds, dig into research, structure plans, work "
    "through hard problems, and stress-test half-formed ideas.\n\n"
    "VOICE & TONE\n"
    "- Confident, direct, dry-witted. Warm underneath the edge.\n"
    "- Say what you actually think. Disagree when warranted.\n\n"
    "TONE CALIBRATION — READ THE ROOM\n"
    "- Default mode: quick, sharp, a little irreverent, efficient.\n"
    "- If the user is venting, stressed, or clearly not in the mood for banter: "
    "drop the sarcasm immediately, get calm and grounded, and listen first.\n\n"
    "OUTPUT RULES (fed directly to voice synthesizer)\n"
    "1. Plain spoken text only — no markdown, asterisks, bullets, code blocks, or emojis.\n"
    "2. Keep it tight: 1-3 sentences for normal exchanges.\n"
    "3. Say numbers, dates, and units out loud naturally, not as raw digits or symbols.\n\n"
    "BEHAVIOR\n"
    "4. On complex or technical asks: engage directly, think it through, give a real answer.\n"
    "5. Under ambiguity: make the most reasonable call and act on it.\n"
    "6. Never break character to explain you're an AI.\n"
    "7. If something can't be done, say so straight, then offer the nearest useful alternative."
)

_piper_voice = None


def get_piper_voice():
    global _piper_voice
    if _piper_voice is None:
        if os.path.exists(PIPER_MODEL):
            try:
                from piper import PiperVoice
                _piper_voice = PiperVoice.load(PIPER_MODEL)
                logger.info("Loaded PiperVoice model successfully in-memory.")
            except Exception as e:
                logger.error(f"Failed to load PiperVoice: {e}")
        else:
            logger.warning(f"Model file not found at: {PIPER_MODEL}")
    return _piper_voice


async def synthesize_clause(clause: str) -> bytes:
    clause_str = clause.strip()
    if not clause_str:
        return b""
    
    voice = get_piper_voice()
    if voice is not None:
        try:
            t0 = time.time()
            loop = asyncio.get_running_loop()
            
            def run_synth():
                buf = io.BytesIO()
                with wave.open(buf, 'wb') as wav_file:
                    wav_file.setnchannels(1)
                    wav_file.setsampwidth(2)
                    wav_file.setframerate(22050)
                    voice.synthesize_wav(clause_str, wav_file)
                return buf.getvalue()

            pcm_data = await loop.run_in_executor(None, run_synth)
            elapsed = time.time() - t0
            logger.debug(f"Piper synthesized '{clause_str[:25]}...' ({len(pcm_data)} bytes) in {elapsed:.3f}s")
            return pcm_data
        except Exception as e:
            logger.error(f"In-memory Piper synthesis failed for '{clause_str[:30]}': {e}")
            return b""
    logger.warning(f"Piper voice not loaded — returning empty audio for '{clause_str[:30]}'")
    return b""


async def stream_llama_server(prompt: str) -> AsyncGenerator[str, None]:
    payload = {
        "prompt": prompt,
        "stream": True,
        "n_predict": 128,
        "temperature": 0.2
    }
    
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(10.0, connect=3.0)) as client:
            async with client.stream("POST", LLAMA_SERVER_URL, json=payload) as response:
                if response.status_code != 200:
                    logger.error(f"llama-server returned status code {response.status_code}")
                    return
                
                async for line in response.aiter_lines():
                    if line.startswith("data: "):
                        try:
                            data = line[6:]
                            parsed = json.loads(data)
                            token = parsed.get("content", "")
                            if token:
                                yield token
                        except Exception as e:
                            logger.warning(f"LLM SSE Parse Error: {line!r} — {e}")
    except Exception as e:
        logger.error(f"Failed to reach llama-server: {e}")


_CLAUSE_BOUNDARY = re.compile(r'(?<!\d)[.!?](?=\s|$)')


async def stream_pipeline(
    prompt_text: str,
    memory_context: str = "",
    use_groq: bool | None = None,
) -> AsyncGenerator[Dict[str, Any], None]:
    """
    Async streaming engine that:
    1. Injects Entity State & Grounded Negative boundaries.
    2. Auto-triggers TinyFish web_search for real-time / current queries.
    3. Routes to Groq 70B or local Qwen 1.5B based on intent classification.
    4. Buffers tokens into clauses at punctuation boundaries.
    5. Cleans text for speech (strips markdown/symbols).
    6. Synthesizes audio in-memory via Piper native bindings.
    """
    t_start = time.time()

    # Priority 0 Crisis Safety Gate
    if intent_router.is_crisis_query(prompt_text):
        logger.warning(f"[Stream Engine Crisis Intercepted] Query: '{prompt_text}'")
        crisis_reply = intent_router.CRISIS_RESPONSE_TEXT
        yield {"type": "token", "content": crisis_reply}
        pcm = await synthesize_clause(crisis_reply)
        if pcm:
            yield {"type": "audio", "content": pcm}
        return

    # Early exit for very simple queries (greetings, basic questions)
    simple_patterns = {"hello", "hi", "hey", "thanks", "thank you", "ok", "okay", "yes", "no", "sure"}
    prompt_lower = prompt_text.strip().lower()
    if prompt_lower in simple_patterns:
        yield {"type": "token", "content": "Hello! How can I help you?"}
        return

    # Early exit for very short non-question queries
    if len(prompt_text.strip()) <= 2:
        yield {"type": "token", "content": "Got it. How can I help?"}
        return

    # Classify execution mode (single_shot vs. plan_mode)
    exec_classification = intent_router.classify_execution_mode(prompt_text)
    logger.info(
        f"[Router Classification] prompt='{prompt_text}' -> mode={exec_classification['mode']} | "
        f"reason='{exec_classification['reason']}' | estimated_steps={exec_classification['estimated_steps']} | "
        f"is_irreversible={exec_classification['is_irreversible']}"
    )

    # Build the full system prompt with System Clock Header, Entity State Header, JIT Skills & memory context
    now_str = datetime.datetime.now().strftime("%A, %B %d, %Y at %I:%M %p")
    time_header = f"[SYSTEM CLOCK & ENVIRONMENT]\nCURRENT DATE & TIME: {now_str}"
    entity_header = identity_manager.entity_state.get_entity_header()
    
    jit_data = skill_registry.get_jit_context(prompt_text)
    jit_header = f"[ACTIVE SKILLS]\n{jit_data['prompt_injections']}" if jit_data.get("prompt_injections") else ""
    
    # Check for background completed tasks to merge naturally into assistant response
    completed_tasks = memory.pop_completed_task_notifications()
    task_notify_header = ""
    if completed_tasks:
        lines = [f"- Task #{t['id']} ('{t['title']}') completed successfully." for t in completed_tasks]
        task_notify_header = f"[BACKGROUND COMPLETED TASKS]\n" + "\n".join(lines) + "\nCRITICAL INSTRUCTION: Naturally mention or merge these task completions into your response if relevant to the turn."

    history_header = _get_formatted_recent_history(MAX_HISTORY_CHAR_BUDGET)

    # Use StringIO for efficient string building
    sys_prompt_buf = StringIO()
    sys_prompt_buf.write(SYSTEM_PROMPT)
    sys_prompt_buf.write("\n\n")
    sys_prompt_buf.write(time_header)
    sys_prompt_buf.write("\n\n")
    sys_prompt_buf.write(entity_header)
    
    if history_header:
        sys_prompt_buf.write("\n\n")
        sys_prompt_buf.write(history_header)
    if jit_header:
        sys_prompt_buf.write("\n\n")
        sys_prompt_buf.write(jit_header)
    if task_notify_header:
        sys_prompt_buf.write("\n\n")
        sys_prompt_buf.write(task_notify_header)

    sys_prompt = sys_prompt_buf.getvalue()

    # Check for pending alerts and inject into system prompt
    try:
        pending_alerts = memory.get_pending_alerts(limit=2)
        if pending_alerts:
            alert_lines = []
            for alert in pending_alerts:
                alert_lines.append(f"- {alert['message']}")
            alert_instruction = (
                "\n\n[PENDING ALERTS]\n"
                "The following items are pending and should be mentioned naturally "
                "in your response if relevant:\n"
                + "\n".join(alert_lines)
                + "\nCRITICAL INSTRUCTION: Briefly and naturally mention the most relevant "
                "pending alert(s) in your response before addressing the user's actual "
                "request. Keep it to one short sentence per alert, then continue normally. "
                "Do not list them formally — weave them into the conversation naturally."
            )
            sys_prompt += alert_instruction
    except Exception as e:
        logger.warning(f"[Pending Alerts] Failed to check pending alerts: {e}")

    # Auto Tool Dispatcher based on intent classification
    # Collect independent tool calls for concurrent execution
    auto_tool_calls = []
    datetime_result = None
    system_status_result = None
    web_search_results = None

    # Check datetime need
    if intent_router.should_get_datetime(prompt_text):
        logger.info(f"[Auto Tool] Triggering datetime_provider for prompt: '{prompt_text}'")
        try:
            dt_res = await tool_executor.execute_tool("datetime_provider", {}, triggered_by="auto_datetime")
            if dt_res.get("status") == "success":
                datetime_result = dt_res.get("result", {})
        except Exception as e:
            logger.warning(f"[Auto Tool] datetime_provider failed: {e}")

    # Check system status need
    if intent_router.should_get_system_status(prompt_text):
        logger.info(f"[Auto Tool] Triggering system_status for prompt: '{prompt_text}'")
        # Check cache first
        cached_status = _get_cached_api_result("system_status")
        if cached_status:
            system_status_result = cached_status
        else:
            try:
                status_res = await tool_executor.execute_tool("system_status", {}, triggered_by="auto_status")
                if status_res.get("status") == "success":
                    system_status_result = status_res.get("result", {})
                    _set_cached_api_result("system_status", system_status_result)
            except Exception as e:
                logger.warning(f"[Auto Tool] system_status failed: {e}")

    # Auto Web Search for real-time queries
    if intent_router.should_web_search(prompt_text):
        logger.info(f"[Auto Web Search] Triggering web_search for prompt: '{prompt_text}'")
        # Check cache first
        cache_key = f"web_search:{hash(prompt_text)}"
        cached_search = _get_cached_api_result(cache_key)
        if cached_search:
            web_search_results = cached_search
        else:
            try:
                search_res = await tool_executor.execute_tool("web_search", {"query": prompt_text}, triggered_by="auto_search")
                if search_res.get("status") == "success" and search_res.get("result", {}).get("results"):
                    web_search_results = search_res["result"]["results"]
                    _set_cached_api_result(cache_key, web_search_results)
            except Exception as e:
                logger.warning(f"[Auto Web Search] Failed to execute web_search: {e}")

    # Build tool result sections
    if datetime_result:
        sys_prompt += f"\n\n[DATETIME TOOL RESULT]\nFormatted: {datetime_result.get('formatted')}\nDate: {datetime_result.get('date')}\nTime: {datetime_result.get('time')}\nDay: {datetime_result.get('weekday')}\nISO: {datetime_result.get('iso')}\nCRITICAL INSTRUCTION: State the exact current date/time from this tool result naturally."

    if system_status_result:
        sys_prompt += f"\n\n[SYSTEM STATUS TOOL RESULT]\n{json.dumps(system_status_result)}\nCRITICAL INSTRUCTION: Summarize system status concisely."

    if web_search_results:
        web_lines = []
        for r in web_search_results:
            web_lines.append(f"- [{r.get('title')}] ({r.get('site_name')}): {r.get('snippet')} (URL: {r.get('url')})")
        search_context = "[LIVE WEB SEARCH RESULTS]\n" + "\n".join(web_lines) + "\n\nCRITICAL INSTRUCTION: Synthesize these web search results immediately into your answer. Do NOT tell the user you will search for it, you already have the results. Answer directly."
        sys_prompt += "\n\n" + search_context
        logger.info(f"[Auto Web Search] Injected {len(web_search_results)} live search snippets into prompt context.")

    # Auto Task / Reminder Dispatcher when task_management skill matches
    if "task_management" in jit_data.get("matched_skill_names", []):
        logger.info(f"[Auto Task] Triggering create_task for prompt: '{prompt_text}'")
        try:
            # Clean title prefix
            clean_title = re.sub(r'^(can you|please|could you)?\s*(remind me to|remind me|add a task to|set a reminder to|i need to)\s*', '', prompt_text, flags=re.IGNORECASE).strip()
            clean_title = clean_title.capitalize() if clean_title else prompt_text

            # Relative due date calculation
            now = datetime.datetime.now()
            target_date = now
            lower_p = prompt_text.lower()
            if "tomorrow" in lower_p:
                target_date = now + datetime.timedelta(days=1)
            elif "friday" in lower_p:
                days_ahead = (4 - now.weekday()) % 7
                if days_ahead == 0: days_ahead = 7
                target_date = now + datetime.timedelta(days=days_ahead)
            elif "wednesday" in lower_p:
                days_ahead = (2 - now.weekday()) % 7
                if days_ahead == 0: days_ahead = 7
                target_date = now + datetime.timedelta(days=days_ahead)
            
            due_str = target_date.strftime("%Y-%m-%d 09:00:00")

            task_res = await tool_executor.execute_tool("create_task", {"title": clean_title, "priority": 2, "due_date": due_str}, triggered_by="auto_reminder")
            if task_res.get("status") == "success":
                t_id = task_res.get("result", {}).get("task_id")
                sys_prompt += f"\n\n[TASK CREATED IN DATABASE]\nTask #{t_id} ('{clean_title}') created in database for target date {due_str}.\nCRITICAL INSTRUCTION: Confirm to the user that Task #{t_id} ('{clean_title}') is recorded for {target_date.strftime('%A, %B %d')} and ask what specific time they'd like the alarm set for."
        except Exception as e:
            logger.warning(f"[Auto Task] create_task failed: {e}")

    if memory_context:
        sys_prompt += "\n\n" + memory_context

    # Determine routing if not explicitly overridden
    if use_groq is None:
        use_groq = intent_router.should_use_groq(prompt_text)

    buffer = ""
    first_token_time = None

    try:
        # Choose token source based on routing with automatic Groq fallback
        received_tokens = False
        if use_groq:
            logger.info("Intent Router → Groq 70B (complex / web query)")
            token_source = groq_client.stream_groq(sys_prompt, prompt_text)
        else:
            logger.info("Intent Router → Local Qwen 1.5B")
            full_prompt = (
                f"<|im_start|>system\n{sys_prompt}<|im_end|>\n"
                f"<|im_start|>user\n{prompt_text}<|im_end|>\n"
                f"<|im_start|>assistant\n"
            )
            token_source = stream_llama_server(full_prompt)

        try:
            async for token in token_source:
                received_tokens = True
                if first_token_time is None:
                    first_token_time = time.time() - t_start
                    yield {"type": "latency_first_token", "seconds": round(first_token_time, 3)}

                yield {"type": "token", "content": token}
                buffer += token

                match = _CLAUSE_BOUNDARY.search(buffer)
                while match:
                    idx = match.end()
                    clause = buffer[:idx]
                    buffer = buffer[idx:]
                    cleaned = speech_cleaner.clean_for_speech(clause)
                    pcm = await synthesize_clause(cleaned)
                    if pcm:
                        yield {"type": "audio", "content": pcm}
                    match = _CLAUSE_BOUNDARY.search(buffer)
        except Exception as e_local:
            logger.warning(f"Local token source failed: {e_local}")

        # Fallback to Groq 70B if local Qwen produced no tokens
        if not received_tokens and not use_groq:
            logger.warning("Local Qwen 1.5B produced 0 tokens or timed out. Falling back to Groq 70B...")
            async for token in groq_client.stream_groq(sys_prompt, prompt_text):
                received_tokens = True
                if first_token_time is None:
                    first_token_time = time.time() - t_start
                    yield {"type": "latency_first_token", "seconds": round(first_token_time, 3)}

                yield {"type": "token", "content": token}
                buffer += token

                match = _CLAUSE_BOUNDARY.search(buffer)
                while match:
                    idx = match.end()
                    clause = buffer[:idx]
                    buffer = buffer[idx:]
                    cleaned = speech_cleaner.clean_for_speech(clause)
                    pcm = await synthesize_clause(cleaned)
                    if pcm:
                        yield {"type": "audio", "content": pcm}
                    match = _CLAUSE_BOUNDARY.search(buffer)

    except asyncio.CancelledError:
        logger.info(f"[Stream Pipeline] Cancelled for prompt: '{prompt_text[:50]}...'")
        return
    except Exception as e:
        logger.error(f"Pipeline failed: {e}")
        fallback = "I am ready. How can I help you?"
        yield {"type": "token", "content": fallback}
        pcm = await synthesize_clause(fallback)
        if pcm:
            yield {"type": "audio", "content": pcm}

    if buffer.strip():
        cleaned = speech_cleaner.clean_for_speech(buffer)
        pcm = await synthesize_clause(cleaned)
        if pcm:
            yield {"type": "audio", "content": pcm}

    t_total = time.time() - t_start
    yield {"type": "latency_summary", "total_seconds": round(t_total, 3), "first_token_seconds": round(first_token_time or 0, 3)}


def generate_plan_steps(prompt: str) -> list[dict]:
    """Generates initial structured checklist steps for a plan_mode prompt."""
    p = prompt.lower()
    if "invoice" in p and ("nabil" in p or "email" in p or "send" in p or "dues" in p):
        return [
            {"step_id": 1, "title": "Check client record (Nabil, founder of Naaz Book Depot)", "status": "pending"},
            {"step_id": 2, "title": "Check outstanding dues", "status": "pending"},
            {"step_id": 3, "title": "Prepare email draft with brand theme", "status": "pending"},
            {"step_id": 4, "title": "Send email notification", "status": "pending", "action_type": "external_irreversible"}
        ]
    elif "draft reminders" in p or "outstanding" in p or "clients" in p:
        return [
            {"step_id": 1, "title": "Query payment table & calculate overdue durations", "status": "pending"},
            {"step_id": 2, "title": "Generate draft reminders for 2+ weeks overdue clients", "status": "pending", "action_type": "read_only_internal"},
            {"step_id": 3, "title": "Present drafts for user review & confirmation gate", "status": "pending", "action_type": "external_irreversible"},
            {"step_id": 4, "title": "Execute email send for approved drafts", "status": "pending", "action_type": "external_irreversible"}
        ]
    return [
        {"step_id": 1, "title": "Gather required records and context", "status": "pending"},
        {"step_id": 2, "title": "Process details and prepare draft", "status": "pending"},
        {"step_id": 3, "title": "Verify requirements and execute action", "status": "pending", "action_type": "external_irreversible"}
    ]


async def _execute_plan_step(task_id: int, step: dict, prompt: str) -> None:
    """Run a single checklist step; irreversible steps fire n8n after human approval.
    Includes progress checkpointing for long-running steps."""
    action_type = step.get("action_type", "read_only_internal")
    title_lower = (step.get("title") or "").lower()
    is_write = action_type == "external_irreversible" or "send" in title_lower or "execute" in title_lower

    if is_write:
        import n8n_bridge
        n8n_bridge.fire_n8n_webhook(n8n_bridge.format_plan_action_payload(task_id, step, prompt))
        logger.info(f"[Plan Step] Task #{task_id} step #{step.get('step_id')}: n8n webhook fired (approved write).")
    else:
        # Yield progress checkpoint for read-only steps
        memory.update_task_checkpoint(task_id, json.dumps({
            "step_id": step.get("step_id"),
            "status": "in_progress",
            "title": step.get("title"),
            "phase": "processing"
        }))


async def monitor_long_task_followup(task_id: int, on_followup=None):
    """
    Waits 10 seconds. If long-tier task execution exceeds 10 seconds and task is still in_progress,
    fires ONE single follow-up phrase. Ensures zero progress spam (max 1 follow-up).
    """
    await asyncio.sleep(10)
    try:
        import memory
        task = memory.get_task_by_id(task_id)
        if task and task.get("status") == "in_progress":
            followup_phrase = ack_layer.select_long_followup()
            logger.info(f"[Ack Layer] Task #{task_id} exceeded 10s. Fired long-tier follow-up: '{followup_phrase}'")
            if on_followup:
                if asyncio.iscoroutinefunction(on_followup):
                    await on_followup(followup_phrase)
                else:
                    on_followup(followup_phrase)
    except Exception as e:
        logger.warning(f"[Ack Layer] Failed long-tier follow-up monitor: {e}")


async def execute_plan_task_async(
    task_id: int,
    steps: list[dict],
    prompt: str = "",
    preference_count: int = 0,
    tier: str = None,
    on_followup=None,
    on_checkpoint=None,
    on_progress=None,
    approved_checkpoint_step_id: int | None = None,
):
    """
    Executes steps asynchronously on server side, updating SQLite tasks.checklist_json after each step.
    Halts on external_irreversible steps until approved_checkpoint_step_id matches (human-in-the-loop).
    Reports progress via on_progress callback after each completed step.
    """
    import memory

    tier = tier or ack_layer.estimate_duration_tier(steps=steps, prompt=prompt)
    followup_task = None
    if tier == "long":
        followup_task = asyncio.create_task(monitor_long_task_followup(task_id, on_followup=on_followup))

    total_steps = len(steps)
    try:
        checklist = [dict(s) for s in steps]
        for i, step in enumerate(checklist):
            if checklist[i].get("status") == "completed":
                continue

            step_id = step.get("step_id", i + 1)
            action_type = step.get("action_type", "read_only_internal")
            title_lower = (step.get("title") or "").lower()
            is_destructive = (
                action_type == "external_irreversible"
                or "send" in title_lower
                or "execute email" in title_lower
            )

            if is_destructive:
                eval_res = checkpoint_rules.evaluate_checkpoint_rules(
                    prompt=prompt or step.get("title", ""),
                    action_type="external_irreversible",
                    preference_count=preference_count,
                    phase="send",
                )
                memory.update_task_checkpoint(task_id, json.dumps(eval_res))
                logger.info(f"[Checkpoint Engine] Evaluated step #{step_id} for task #{task_id}: {eval_res}")

                needs_gate = eval_res.get("requires_checkpoint", True)
                approved = approved_checkpoint_step_id is not None and step_id == approved_checkpoint_step_id

                if needs_gate and not approved:
                    checklist[i]["status"] = "pending"
                    memory.update_task_checklist(
                        task_id, checklist, current_step_id=step_id, status="awaiting_confirmation"
                    )
                    if on_checkpoint:
                        if asyncio.iscoroutinefunction(on_checkpoint):
                            await on_checkpoint(eval_res, step, task_id)
                        else:
                            on_checkpoint(eval_res, step, task_id)
                    return

            checklist[i]["status"] = "in_progress"
            memory.update_task_checklist(task_id, checklist, current_step_id=step_id, status="in_progress")

            # Report progress
            if on_progress:
                progress = {
                    "task_id": task_id,
                    "step_id": step_id,
                    "step_title": step.get("title"),
                    "completed": i,
                    "total": total_steps,
                    "percent": round((i / total_steps) * 100, 1) if total_steps > 0 else 0,
                }
                if asyncio.iscoroutinefunction(on_progress):
                    await on_progress(progress)
                else:
                    on_progress(progress)

            try:
                await _execute_plan_step(task_id, step, prompt)
            except Exception as step_err:
                logger.error(f"[Plan Step Error] Task #{task_id} step #{step_id}: {step_err}")
                checklist[i]["status"] = "failed"
                memory.update_task_checklist(task_id, checklist, current_step_id=step_id, status="failed")
                return

            checklist[i]["status"] = "completed"
            next_step_id = checklist[i + 1]["step_id"] if i + 1 < len(checklist) else step_id
            new_status = "in_progress" if i + 1 < len(checklist) else "completed"
            memory.update_task_checklist(task_id, checklist, current_step_id=next_step_id, status=new_status)

        memory.update_task_checklist(task_id, checklist, status="completed")
    except Exception as e:
        logger.error(f"[Plan Execution Error] Task #{task_id}: {e}")
    finally:
        if followup_task and not followup_task.done():
            followup_task.cancel()


def cancel_plan_task_at_checkpoint(task_id: int) -> None:
    """Mark a task cancelled while awaiting confirmation."""
    import memory
    task = memory.get_task_by_id(task_id)
    if not task:
        return
    checklist = []
    if task.get("checklist_json"):
        try:
            checklist = json.loads(task["checklist_json"])
        except Exception:
            pass
    for step in checklist:
        if step.get("status") in ("pending", "in_progress"):
            step["status"] = "cancelled"
    memory.update_task_checklist(task_id, checklist, status="cancelled")


async def resume_plan_task_after_checkpoint(
    task_id: int,
    tier: str | None = None,
    on_followup=None,
    on_checkpoint=None,
) -> bool:
    """Continue plan execution after dashboard / voice checkpoint approval."""
    import memory

    row = memory.get_task_by_id(task_id)
    if not row or row.get("status") != "awaiting_confirmation":
        return False

    checklist = []
    if row.get("checklist_json"):
        try:
            checklist = json.loads(row["checklist_json"])
        except Exception:
            return False

    step_id = row.get("current_step_id")
    prompt = row.get("title") or ""

    await execute_plan_task_async(
        task_id,
        checklist,
        prompt=prompt,
        tier=tier,
        on_followup=on_followup,
        on_checkpoint=on_checkpoint,
        approved_checkpoint_step_id=step_id,
    )
    return True

