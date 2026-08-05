import os
import sys
import time
import asyncio
import json
import logging
import tempfile
from datetime import datetime, timezone

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

try:
    import psutil
except ImportError:
    psutil = None

# Proactive notification settings
PROACTIVE_CHECK_INTERVAL_SEC = 30  # How often to check for urgent alerts (tunable constant)

from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect, UploadFile, File
from fastapi.responses import FileResponse, HTMLResponse, Response, JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

import memory
import stream_engine
import intent_router
import llama_server_manager
import n8n_bridge
import greeting_cache
import speech_cleaner
import identity_manager
import identity_interceptor
import checkpoint_rules
import ack_layer
import turn_handler
from typing import Optional, Any
import tool_registry
import tool_executor
import scheduler
import stt_client

# Phase 1: Multi-agent pipeline imports
from api.manager_agent import break_task_into_steps
from api.synthesizer_agent import GeminiSynthesizer
from api.synthesizer_triggers import should_use_gemini_synthesis

# Configure logging
logging.basicConfig(
    level=os.environ.get("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s [%(name)s] %(levelname)s: %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger("friday")

HOME = os.path.expanduser("~")
CLIENT_OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "client-next", "out"))
CLIENT_HTML = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "client", "index.html"))

START_TIME = time.time()
LOG_HISTORY: list[str] = []


def log_info(msg: str) -> None:
    timestamp = time.strftime("%Y-%m-%d %H:%M:%S")
    entry = f"[{timestamp}] {msg}"
    logger.info(msg)
    LOG_HISTORY.append(entry)


# Global flag to track if a response is currently streaming (for proactive guard)
_response_streaming = False


def set_response_streaming(value: bool) -> None:
    """Set whether a response is currently streaming (for proactive guard)."""
    global _response_streaming
    _response_streaming = value


def is_response_streaming() -> bool:
    """Check if a response is currently streaming (for proactive guard)."""
    return _response_streaming


async def _deliver_proactive_alert(alert: dict, websocket: WebSocket) -> bool:
    """Deliver a proactive alert via the existing TTS pipeline.
    Returns True if delivered successfully."""
    try:
        message = alert["message"]
        alert_id = alert["id"]
        
        log_info(f"[Proactive] Delivering alert #{alert_id}: {message[:60]}...")
        
        # Send token event with source=proactive
        await websocket.send_text(json.dumps({
            "type": "token", 
            "text": message,
            "source": "proactive"
        }))
        
        # Synthesize audio using existing TTS pipeline
        pcm = await stream_engine.synthesize_clause(message)
        if pcm:
            await websocket.send_bytes(pcm)
        
        # Mark alert as delivered
        memory.mark_alert_delivered(alert_id)
        log_info(f"[Proactive] Alert #{alert_id} delivered successfully")
        return True
    except Exception as e:
        log_info(f"[Proactive] Failed to deliver alert #{alert.get('id', '?')}: {e}")
        return False


async def _proactive_checker_loop(app: FastAPI):
    """Background task that periodically checks for urgent proactive alerts."""
    log_info(f"[Proactive] Background checker started (interval: {PROACTIVE_CHECK_INTERVAL_SEC}s)")
    
    while True:
        try:
            await asyncio.sleep(PROACTIVE_CHECK_INTERVAL_SEC)
            
            # Check if WebSocket client is connected
            ws = app.state.active_websocket
            if ws is None:
                continue  # No client connected, skip
            
            # Check if a response is currently streaming (guard against overlap)
            if is_response_streaming():
                continue  # Defer until current response finishes
            
            # Query for urgent proactive alerts
            urgent_alerts = memory.get_pending_alerts(limit=1, proactive_only=True)
            if not urgent_alerts:
                continue  # No urgent alerts
            
            # Deliver the most urgent alert
            alert = urgent_alerts[0]
            log_info(f"[Proactive] Found urgent alert #{alert['id']}, delivering proactively")
            
            # Set streaming flag to guard against new user requests during proactive delivery
            set_response_streaming(True)
            
            try:
                await _deliver_proactive_alert(alert, app.state.active_websocket)
            finally:
                set_response_streaming(False)
                
        except asyncio.CancelledError:
            log_info("[Proactive] Background checker cancelled")
            break
        except Exception as e:
            log_info(f"[Proactive] Checker loop error: {e}")
            # Continue running on error
    if len(LOG_HISTORY) > 300:
        LOG_HISTORY.pop(0)


class ChatRequest(BaseModel):
    prompt: str


class TaskCreate(BaseModel):
    title: str
    priority: int = 1
    due_date: str = None


class ToolExecuteRequest(BaseModel):
    tool_name: str
    arguments: dict = {}
    triggered_by: str = "user"


class CronJobCreate(BaseModel):
    name: str
    schedule: str
    tool_name: str
    input_json: Optional[Any] = None


# --- Lifespan context manager (replaces deprecated @app.on_event) ---

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup: init DB + launch scheduler + launch llama-server + pre-load Piper TTS. Shutdown: stop scheduler + stop llama-server."""
    memory.init_db()
    scheduler.start()
    llama_proc = None
    try:
        llama_proc = await llama_server_manager.lifespan_startup()
    except Exception as e:
        log_info(f"Failed to start llama-server daemon: {e}")
    app.state.llama_proc = llama_proc
    app.state.active_websocket = None
    # Start proactive notification background checker
    proactive_task = asyncio.create_task(_proactive_checker_loop(app))
    # Pre-load Piper TTS model so first request isn't delayed by ONNX cold-start
    log_info("Pre-loading Piper TTS voice model...")
    stream_engine.get_piper_voice()
    # Load stored User Identity facts from DB into RAM
    identity_manager.load_user_identity_from_db()
    log_info("Friday Engine Started. System Initialized.")
    yield
    # Shutdown
    proactive_task.cancel()
    try:
        await proactive_task
    except asyncio.CancelledError:
        pass
    await scheduler.stop()
    if llama_proc:
        llama_server_manager.lifespan_shutdown(llama_proc)


app = FastAPI(title="Friday Engine API", lifespan=lifespan)

from fastapi.staticfiles import StaticFiles
if os.path.exists(os.path.join(CLIENT_OUT_DIR, "_next")):
    app.mount("/_next", StaticFiles(directory=os.path.join(CLIENT_OUT_DIR, "_next")), name="next_static")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Friday-Reply", "X-Friday-Memory"],
)


# --- Health & Status ---

@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/favicon.ico")
async def get_favicon():
    favicon_path = os.path.join(CLIENT_OUT_DIR, "favicon.ico") if os.path.exists(CLIENT_OUT_DIR) else os.path.join(os.path.dirname(__file__), "favicon.ico")
    if os.path.exists(favicon_path):
        return FileResponse(favicon_path, media_type="image/x-icon")
    return Response(content=b"", media_type="image/x-icon")


@app.get("/")
async def get_client():
    next_index = os.path.join(CLIENT_OUT_DIR, "index.html")
    if os.path.exists(next_index):
        return FileResponse(next_index, media_type="text/html")
    elif os.path.exists(CLIENT_HTML):
        return FileResponse(CLIENT_HTML, media_type="text/html")
    return HTMLResponse("<h2>Friday Engine API Running</h2>")


@app.get("/status")
async def get_status():
    uptime = time.time() - START_TIME
    ram_info = {
        "total_mb": None, "available_mb": None,
        "used_mb": None, "percent": None
    }
    swap_info = {
        "total_mb": None, "free_mb": None,
        "used_mb": None, "percent": None
    }
    cpu_percent = None
    if psutil:
        vm = psutil.virtual_memory()
        sm = psutil.swap_memory()
        ram_info = {
            "total_mb": round(vm.total / (1024 * 1024), 2),
            "available_mb": round(vm.available / (1024 * 1024), 2),
            "used_mb": round(vm.used / (1024 * 1024), 2),
            "percent": vm.percent,
        }
        swap_info = {
            "total_mb": round(sm.total / (1024 * 1024), 2),
            "free_mb": round(sm.free / (1024 * 1024), 2),
            "used_mb": round(sm.used / (1024 * 1024), 2),
            "percent": sm.percent,
        }
        cpu_percent = psutil.cpu_percent(interval=None)

    # Check llama-server health
    llama_healthy = False
    try:
        import httpx
        async with httpx.AsyncClient(timeout=2.0) as client:
            r = await client.get(f"{llama_server_manager.LLAMA_URL}/health")
            llama_healthy = r.status_code == 200
    except Exception:
        pass

    # Active tasks count
    active_tasks = memory.get_active_tasks()

    return {
        "status": "online",
        "uptime": round(uptime, 2),
        "cpu_percent": cpu_percent if cpu_percent is not None else 0.0,
        "ram": ram_info,
        "swap": swap_info,
        "services": {
            "uvicorn": "up",
            "llama_server": "up" if llama_healthy else "down",
            "groq": "up",
        },
        "active_task_count": len(active_tasks),
        "models": {
            "qwen": llama_healthy,
            "piper": stream_engine.get_piper_voice() is not None,
        },
    }


# NOTE: Known gap — this endpoint currently has NO auth, matching the rest of main.py.
# Access is restricted via Tailscale VPN network boundary. Auth is a separate task covering /tools/execute too.
@app.post("/stt/transcribe")
async def transcribe_audio_endpoint(file: UploadFile = File(...)):
    audio_bytes = await file.read()
    if len(audio_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Audio file size exceeds 10MB limit.")

    filename = file.filename or "audio.webm"
    content_type = file.content_type or "audio/webm"

    res = await stt_client.transcribe_audio(audio_bytes, filename, content_type)
    if not res["success"]:
        return JSONResponse(status_code=502, content={"error": res["error"]})

    return {"text": res["text"], "latency": res["latency"]}


@app.get("/logs")
async def get_logs():
    return {"logs": LOG_HISTORY}


# --- Memory & Tasks ---

@app.get("/memory")
async def get_memory():
    return {
        "notes": memory.get_recent_memories(limit=50),
        "conversations": memory.get_recent_conversations(limit=50),
    }


@app.get("/tasks")
async def get_tasks():
    return {"tasks": memory.get_active_tasks()}


@app.post("/tasks")
async def create_task(payload: TaskCreate):
    if not payload.title or not payload.title.strip():
        raise HTTPException(status_code=400, detail="Task title cannot be empty.")
    task_id = memory.add_task(
        title=payload.title.strip(),
        priority=payload.priority,
        due_date=payload.due_date,
    )
    log_info(f"Task created: #{task_id} - '{payload.title}'")

    task_payload = n8n_bridge.format_task_payload({
        "id": task_id,
        "title": payload.title.strip(),
        "priority": payload.priority,
        "due_date": payload.due_date,
        "status": "pending",
    })
    n8n_bridge.fire_n8n_webhook(task_payload)

    return {"status": "success", "task_id": task_id}


@app.post("/tasks/{id}/complete")
async def complete_task_endpoint(id: int):
    memory.complete_task(id)
    log_info(f"Task completed: #{id}")
    return {"status": "completed", "task_id": id}


@app.post("/tasks/{id}/cancel")
async def cancel_task_endpoint(id: int):
    memory.cancel_task(id)
    log_info(f"Task cancelled: #{id}")
    return {"status": "cancelled", "task_id": id}


@app.post("/tasks/{id}/approve")
async def approve_task_endpoint(id: int):
    memory.update_task_status(id, "in_progress")
    log_info(f"Task approved & queued for execution: #{id}")
    return {"status": "approved", "task_id": id}


@app.delete("/tasks/{id}")
async def delete_task_endpoint(id: int):
    success = memory.delete_task(id)
    if not success:
        raise HTTPException(status_code=404, detail=f"Task #{id} not found")
    log_info(f"Task deleted: #{id}")
    return {"status": "deleted", "task_id": id}


@app.delete("/tasks")
async def clear_tasks_endpoint(completed_only: bool = False):
    count = memory.clear_all_tasks(completed_only=completed_only)
    log_info(f"Cleared {count} tasks (completed_only={completed_only})")
    return {"status": "cleared", "count": count}


# --- Tools & Execution ---

@app.get("/tools")
async def get_tools():
    reg = tool_registry.get_registry()
    return {"tools": reg.list_tools()}


@app.post("/tools/execute")
async def execute_tool_endpoint(payload: ToolExecuteRequest):
    res = await tool_executor.execute_tool(
        tool_name=payload.tool_name,
        input_args=payload.arguments,
        triggered_by=payload.triggered_by
    )
    return res


# --- Cron / Task Scheduler ---

@app.get("/cron")
async def list_cron():
    return scheduler.list_cron_jobs()


@app.post("/cron")
async def create_cron(job: CronJobCreate):
    try:
        new_job = scheduler.create_cron_job(
            name=job.name,
            schedule=job.schedule,
            tool_name=job.tool_name,
            input_json=job.input_json
        )
        return new_job
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to create cron job: {e}")


@app.delete("/cron/{id}")
async def delete_cron(id: int):
    success = scheduler.delete_cron_job(id)
    if not success:
        raise HTTPException(status_code=404, detail=f"Cron job {id} not found")
    return {"status": "deleted", "id": id}


# --- Chat (REST fallback — no disk I/O) ---

@app.post("/chat")
async def chat(payload: ChatRequest):
    prompt_text = payload.prompt.strip()
    if not prompt_text:
        raise HTTPException(status_code=400, detail="Prompt cannot be empty")

    log_info(f"Received chat prompt: '{prompt_text}'")

    # 0. Priority 0 Crisis Safety Gate (intercepts self-harm/suicide queries before fast-path or search)
    if intent_router.is_crisis_query(prompt_text):
        log_info(f"[CRISIS INTERCEPTED] Query: '{prompt_text}'")
        crisis_reply = intent_router.CRISIS_RESPONSE_TEXT
        pcm = await stream_engine.synthesize_clause(crisis_reply)
        asyncio.create_task(memory.background_memory_maintenance(prompt_text, crisis_reply))
        if pcm:
            safe_header = crisis_reply.replace("\r\n", " ").replace("\n", " ").replace("\r", " ")
            return Response(
                content=pcm,
                media_type="audio/wav",
                headers={
                    "X-Friday-Reply": safe_header,
                    "X-Friday-Memory": "[]",
                },
            )
        return {"reply": crisis_reply, "recalled_memories": []}

    # Check if prompt is a confirmation for a pending task checkpoint
    if turn_handler.is_voice_checkpoint_confirm(prompt_text):
        pending_task = turn_handler.find_awaiting_checkpoint_task()
        if pending_task:
            task_id = pending_task["id"]
            log_info(f"[Task Confirmation Intercepted] Confirming Task #{task_id}")
            result = await turn_handler.handle_checkpoint_decision(task_id=task_id, approved=True)
            reply_text = result.get("reply", "Confirmed.")
            asyncio.create_task(memory.background_memory_maintenance(prompt_text, reply_text))
            return {
                "reply": reply_text,
                "task_id": task_id,
                "status": result.get("status", "in_progress"),
                "recalled_memories": [],
            }

    # Check if prompt is asking for status of a task
    if intent_router.is_status_query(prompt_text):
        task_status = memory.get_task_status_by_query(prompt_text)
        if task_status:
            log_info(f"[Task Status Query Hit] Task #{task_status['task_id']}")
            reply_text = f"Task #{task_status['task_id']}: '{task_status['title']}' (Status: {task_status['status']})\nChecklist:\n"
            for step in task_status.get("checklist", []):
                reply_text += f"- Step {step.get('step_id')}: {step.get('title')} [{step.get('status')}]\n"
            
            reply_text = reply_text.strip()
            asyncio.create_task(memory.background_memory_maintenance(prompt_text, reply_text))
            
            return {
                "reply": reply_text,
                "task_id": task_status["task_id"],
                "status": task_status["status"],
                "checklist": task_status["checklist"],
                "current_step_id": task_status.get("current_step_id"),
                "task": task_status,
                "recalled_memories": []
            }

    # Intent Router classification logging
    classification = intent_router.classify_execution_mode(prompt_text)
    log_info(
        f"[Router Classification] mode={classification['mode']} | "
        f"reason='{classification['reason']}' | steps={classification['estimated_steps']} | "
        f"irreversible={classification['is_irreversible']}"
    )

    if classification["mode"] == "plan_mode":
        # Phase 1: Multi-agent pipeline - Manager → Synthesizer (conditional) → Qwen
        log_info(f"[Phase 1 Pipeline] Multi-step task detected, invoking Manager agent")
        
        # Step 1: Manager Agent (Groq via Agno) - breaks task into steps
        manager_start = time.time()
        manager_result = await break_task_into_steps(prompt_text, {
            "classification": classification,
            "prompt": prompt_text
        })
        manager_latency_ms = (time.time() - manager_start) * 1000
        log_info(f"[Manager Agent] Completed in {manager_latency_ms:.1f}ms, steps: {len(manager_result.get('steps', []))}")

        # Extract steps from Manager result
        manager_steps = manager_result.get("steps", [])
        
        # Convert Manager steps to the format expected by turn_handler
        # Manager steps have: step_number, title, description, estimated_complexity, dependencies, outcome
        # turn_handler expects: step_id, title, status, action_type
        steps = []
        for i, step in enumerate(manager_steps):
            step_dict = {
                "step_id": step.get("step_number", i + 1),
                "title": step.get("title", f"Step {i + 1}"),
                "status": "pending",
                "action_type": "read_only_internal",
                "description": step.get("description", ""),
                "complexity": step.get("estimated_complexity", "medium"),
                "dependencies": step.get("dependencies", []),
                "outcome": step.get("outcome", "")
            }
            steps.append(step_dict)

        # Step 2: Conditional Synthesizer (Gemini) - check if triggered
        synthesizer_start = time.time()
        use_synthesizer = should_use_gemini_synthesis(prompt_text, classification)
        if use_synthesizer:
            log_info(f"[Synthesizer Trigger] Condition met, invoking Gemini Synthesizer")
            try:
                # Initialize Gemini Synthesizer (uses GEMINI_API_KEY from environment)
                synthesizer = GeminiSynthesizer()
                enhanced_result = await synthesizer.enhance_context({
                    "steps": steps,
                    "original_prompt": prompt_text
                }, prompt_text)
                
                # Update steps with enhanced version if available
                if "steps" in enhanced_result:
                    steps = enhanced_result["steps"]
                    log_info(f"[Synthesizer] Enhanced steps: {len(steps)}")
            except Exception as e:
                log_info(f"[Synthesizer Error] Failed, using Manager steps: {e}")
        synthesizer_latency_ms = (time.time() - synthesizer_start) * 1000
        log_info(f"[Synthesizer] Completed in {synthesizer_latency_ms:.1f}ms, triggered: {use_synthesizer}")

        # Build plan context with enhanced steps
        exec_class = intent_router.classify_execution_mode(prompt_text)
        action_type = "external_irreversible" if exec_class.get("is_irreversible") else "read_only_internal"
        eval_res = checkpoint_rules.evaluate_checkpoint_rules(prompt_text, action_type=action_type)
        checkpoint_json_str = json.dumps(eval_res) if eval_res.get("requires_checkpoint") else None

        # Determine tier for acknowledgment
        has_web = intent_router.should_web_search(prompt_text)
        is_bulk = "bulk" in prompt_text.lower() or "clients" in prompt_text.lower()
        tier = ack_layer.estimate_duration_tier(
            steps=steps, has_web_search=has_web, is_bulk=is_bulk, prompt=prompt_text
        )
        entity_name = ack_layer.extract_entity_name(prompt_text)
        ack_phrase = ack_layer.select_ack(tier=tier, entity_name=entity_name)
        log_info(f"[Ack Layer] Plan-mode instant ack selected (tier={tier}): '{ack_phrase}'")

        task_info = memory.create_plan_task(title=prompt_text, steps=steps, checkpoint_json=checkpoint_json_str)
        task_id = task_info["task_id"]
        log_info(f"[Plan Mode Task Created] Task #{task_id}: '{prompt_text}' | Checkpoint: {eval_res}")

        asyncio.create_task(
            stream_engine.execute_plan_task_async(
                task_id, task_info["checklist"], prompt=prompt_text, tier=tier
            )
        )
        
        if eval_res.get("requires_checkpoint"):
            reply_text = f"{ack_phrase} Task #{task_id} created for '{prompt_text}'. Checkpoint: {eval_res['checkpoint_text']}"
        else:
            reply_text = f"{ack_phrase} Task #{task_id} created for '{prompt_text}'. Starting execution."
            
        asyncio.create_task(memory.background_memory_maintenance(prompt_text, reply_text))
        
        return {
            "ack": ack_phrase,
            "ack_tier": tier,
            "reply": reply_text,
            "task_id": task_id,
            "status": task_info["status"],
            "checklist": task_info["checklist"],
            "current_step_id": task_info.get("current_step_id"),
            "checkpoint": eval_res,
            "checkpoint_json": checkpoint_json_str,
            "task": task_info,
            "recalled_memories": [],
            "phase1_pipeline": {
                "manager_latency_ms": manager_latency_ms,
                "synthesizer_latency_ms": synthesizer_latency_ms,
                "synthesizer_triggered": use_synthesizer,
                "manager_steps": len(manager_steps),
                "final_steps": len(steps)
            }
        }

    # 1. L1 Semantic Vector Cache check (sub-3ms response for semantically similar queries)
    sem_hit, sem_reply, sem_audio = memory.semantic_cache.get(prompt_text)
    if sem_hit:
        log_info(f"[L1 Semantic Cache Hit]: '{sem_reply[:40]}...'")
        asyncio.create_task(memory.background_memory_maintenance(prompt_text, sem_reply))
        if sem_audio:
            safe_sem_header = sem_reply.replace("\r\n", " ").replace("\n", " ").replace("\r", " ")
            return Response(
                content=sem_audio,
                media_type="audio/wav",
                headers={
                    "X-Friday-Reply": safe_sem_header,
                    "X-Friday-Memory": "[]",
                },
            )
        return {"reply": sem_reply, "recalled_memories": []}

    # 2. Microsecond O(1) Identity Interceptor (< 0.05 ms)
    ident_hit, ident_reply = identity_interceptor.intercept_identity_query(prompt_text)
    if ident_hit:
        log_info(f"[Identity Interceptor Hit]: '{ident_reply}'")
        pcm = await stream_engine.synthesize_clause(ident_reply)
        asyncio.create_task(memory.background_memory_maintenance(prompt_text, ident_reply))
        if pcm:
            import io, wave
            wav_buf = io.BytesIO()
            with wave.open(wav_buf, 'wb') as wf:
                wf.setnchannels(1)
                wf.setsampwidth(2)
                wf.setframerate(22050)
                wf.writeframes(pcm)
            wav_buf.seek(0)
            safe_ident_header = ident_reply.replace("\r\n", " ").replace("\n", " ").replace("\r", " ")
            return Response(
                content=wav_buf.read(),
                media_type="audio/wav",
                headers={
                    "X-Friday-Reply": safe_ident_header,
                    "X-Friday-Memory": "[]",
                },
            )
        return {"reply": ident_reply, "recalled_memories": []}

    # 3. Check greeting cache (exact string match)
    is_cached, cached_reply = greeting_cache.check_greeting_cache(prompt_text)
    if is_cached:
        log_info(f"[Greeting Cache Hit]: '{cached_reply}'")
        # Synthesize audio directly in-memory
        pcm = await stream_engine.synthesize_clause(cached_reply)
        asyncio.create_task(memory.background_memory_maintenance(prompt_text, cached_reply))

        if pcm:
            # Build a WAV file in-memory from PCM data
            import io, wave, struct
            wav_buf = io.BytesIO()
            with wave.open(wav_buf, 'wb') as wf:
                wf.setnchannels(1)
                wf.setsampwidth(2)
                wf.setframerate(22050)
                wf.writeframes(pcm)
            wav_buf.seek(0)
            safe_cached_header = cached_reply.replace("\r\n", " ").replace("\n", " ").replace("\r", " ")
            return Response(
                content=wav_buf.read(),
                media_type="audio/wav",
                headers={
                    "X-Friday-Reply": safe_cached_header,
                    "X-Friday-Memory": "[]",
                },
            )
        return {"reply": cached_reply, "recalled_memories": []}

    # Full pipeline for non-cached queries
    recalled_memories = memory.search_relevant_memories(prompt_text, limit=3)
    mem_ctx = memory.get_memory_context_string(prompt_text)

    reply_text = ""
    audio_chunks: list[bytes] = []

    if intent_router.should_web_search(prompt_text):
        ack_phrase = ack_layer.select_ack("fast", scenario="web_search")
        log_info(f"[REST Instant Ack] Web Search Detected: '{ack_phrase}'")
        reply_text += ack_phrase + " "

    async for item in stream_engine.stream_pipeline(prompt_text, memory_context=mem_ctx):
        if item["type"] == "token":
            reply_text += item["content"]
        elif item["type"] == "audio":
            audio_chunks.append(item["content"])

    asyncio.create_task(memory.background_memory_maintenance(prompt_text, reply_text))
    log_info(f"Chat Reply Generated: '{reply_text}'")

    if audio_chunks:
        # Concatenate all PCM chunks and wrap in WAV header
        import io, wave
        all_pcm = b"".join(audio_chunks)
        wav_buf = io.BytesIO()
        with wave.open(wav_buf, 'wb') as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(22050)
            wf.writeframes(all_pcm)
        wav_buf.seek(0)
        # Sanitize header to prevent h11 LocalProtocolError on multiline responses
        safe_reply_header = reply_text.replace("\r\n", " ").replace("\n", " ").replace("\r", " ")
        # Store in L1 Semantic Cache for instant future hits
        memory.semantic_cache.put(prompt_text, reply_text, wav_buf.getvalue())
        return Response(
            content=wav_buf.read(),
            media_type="audio/wav",
            headers={
                "X-Friday-Reply": safe_reply_header,
                "X-Friday-Memory": json.dumps(recalled_memories),
            },
        )

    memory.semantic_cache.put(prompt_text, reply_text, b"")
    return {"reply": reply_text, "recalled_memories": recalled_memories}


# --- WebSocket (primary real-time interface) ---

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    # Register active WebSocket for proactive notifications
    websocket.app.state.active_websocket = websocket
    log_info("WebSocket Client Connected over /ws")
    stream_task: asyncio.Task | None = None
    try:
        while True:
            message = await websocket.receive()
            if message.get("type") == "websocket.disconnect":
                log_info("WebSocket Disconnected")
                break

            prompt_text = ""
            checkpoint_handled = False
            if "text" in message and message["text"]:
                raw = message["text"]
                try:
                    data = json.loads(raw)
                    if isinstance(data, dict):
                        if data.get("type") == "checkpoint_response":
                            task_id = data.get("task_id")
                            approved = data.get("action") == "confirm"
                            if task_id is None:
                                pending = turn_handler.find_awaiting_checkpoint_task()
                                task_id = pending["id"] if pending else None
                            if task_id is not None:
                                async def send_ws_followup_resume(phrase: str):
                                    try:
                                        await websocket.send_text(json.dumps({"type": "followup", "text": phrase}))
                                    except Exception:
                                        pass

                                async def send_ws_checkpoint_resume(eval_res, step, tid):
                                    try:
                                        await websocket.send_text(json.dumps({
                                            "type": "checkpoint",
                                            "task_id": tid,
                                            "step_id": step.get("step_id"),
                                            "action_type": eval_res.get("action_type"),
                                            "description": eval_res.get("checkpoint_text", ""),
                                        }))
                                    except Exception:
                                        pass

                                result = await turn_handler.handle_checkpoint_decision(
                                    task_id=int(task_id),
                                    approved=approved,
                                    on_followup=send_ws_followup_resume,
                                    on_checkpoint=send_ws_checkpoint_resume,
                                )
                                reply_text = result.get("reply", "Checkpoint processed.")
                                await websocket.send_text(json.dumps({"type": "token", "text": reply_text}))
                                await websocket.send_text(json.dumps({"type": "end", "stream_seconds": 0.0}))
                            checkpoint_handled = True
                        elif data.get("type") == "cancel_stream":
                            # Cancel any in-flight stream
                            if stream_task and not stream_task.done():
                                log_info("[WS] Received cancel_stream, cancelling active stream task")
                                stream_task.cancel()
                                try:
                                    await stream_task
                                except asyncio.CancelledError:
                                    pass
                                # Send end to reset client state
                                await websocket.send_text(json.dumps({"type": "end", "stream_seconds": 0.0}))
                            checkpoint_handled = True
                        else:
                            prompt_text = data.get("prompt") or data.get("text") or ""
                    elif isinstance(data, str):
                        prompt_text = data
                except Exception:
                    prompt_text = raw
                if not checkpoint_handled and prompt_text:
                    log_info(f"WebSocket Text Prompt: '{prompt_text}'")

            if checkpoint_handled:
                continue

            if prompt_text:
                if turn_handler.is_voice_checkpoint_confirm(prompt_text):
                    pending_task = turn_handler.find_awaiting_checkpoint_task()
                    if pending_task:
                        task_id = pending_task["id"]

                        async def send_ws_followup_voice(phrase: str):
                            try:
                                await websocket.send_text(json.dumps({"type": "followup", "text": phrase}))
                            except Exception:
                                pass

                        async def send_ws_checkpoint_voice(eval_res, step, tid):
                            try:
                                await websocket.send_text(json.dumps({
                                    "type": "checkpoint",
                                    "task_id": tid,
                                    "step_id": step.get("step_id"),
                                    "action_type": eval_res.get("action_type"),
                                    "description": eval_res.get("checkpoint_text", ""),
                                }))
                            except Exception:
                                pass

                        result = await turn_handler.handle_checkpoint_decision(
                            task_id=task_id,
                            approved=True,
                            on_followup=send_ws_followup_voice,
                            on_checkpoint=send_ws_checkpoint_voice,
                        )
                        reply_text = result.get("reply", "Confirmed.")
                        await websocket.send_text(json.dumps({"type": "token", "text": reply_text}))
                        asyncio.create_task(memory.background_memory_maintenance(prompt_text, reply_text))
                        await websocket.send_text(json.dumps({"type": "end", "stream_seconds": 0.0}))
                        continue

                # 0. Priority 0 Crisis Safety Gate (intercepts self-harm/suicide queries before fast-path or search)
                if intent_router.is_crisis_query(prompt_text):
                    log_info(f"[WS CRISIS INTERCEPTED] Query: '{prompt_text}'")
                    crisis_text = intent_router.CRISIS_RESPONSE_TEXT
                    await websocket.send_text(json.dumps({"type": "token", "text": crisis_text}))
                    pcm = await stream_engine.synthesize_clause(crisis_text)
                    if pcm:
                        await websocket.send_bytes(pcm)
                    asyncio.create_task(memory.background_memory_maintenance(prompt_text, crisis_text))
                    await websocket.send_text(json.dumps({"type": "end", "stream_seconds": 0.0}))
                    continue

                if intent_router.is_status_query(prompt_text):
                    task_status = memory.get_task_status_by_query(prompt_text)
                    if task_status:
                        reply_text = f"Task #{task_status['task_id']}: '{task_status['title']}' (Status: {task_status['status']})\nChecklist:\n"
                        for step in task_status.get("checklist", []):
                            reply_text += f"- Step {step.get('step_id')}: {step.get('title')} [{step.get('status')}]\n"
                        reply_text = reply_text.strip()
                        await websocket.send_text(json.dumps({"type": "token", "text": reply_text}))
                        await websocket.send_text(json.dumps({"type": "task_status", "task": task_status}))
                        asyncio.create_task(memory.background_memory_maintenance(prompt_text, reply_text))
                        await websocket.send_text(json.dumps({"type": "end", "stream_seconds": 0.0}))
                        continue

                exec_class = intent_router.classify_execution_mode(prompt_text)
                if exec_class["mode"] == "plan_mode":
                    plan_ctx = turn_handler.build_plan_mode_context(prompt_text)
                    steps = plan_ctx["steps"]
                    eval_res = plan_ctx["eval_res"]
                    checkpoint_json_str = plan_ctx["checkpoint_json_str"]
                    tier = plan_ctx["tier"]
                    ack_phrase = plan_ctx["ack_phrase"]
                    entity_name = ack_layer.extract_entity_name(prompt_text)
                    log_info(f"[WS Ack Layer] Plan-mode instant ack (tier={tier}, entity={entity_name}): '{ack_phrase}'")

                    await websocket.send_text(json.dumps({
                        "type": "ack",
                        "ack": ack_phrase,
                        "text": ack_phrase,
                        "tier": tier,
                        "entity_name": entity_name,
                    }))
                    pcm_ack = await stream_engine.synthesize_clause(ack_phrase)
                    if pcm_ack:
                        await websocket.send_bytes(pcm_ack)

                    task_info = memory.create_plan_task(title=prompt_text, steps=steps, checkpoint_json=checkpoint_json_str)
                    task_id = task_info["task_id"]

                    async def send_ws_followup(phrase: str):
                        try:
                            await websocket.send_text(json.dumps({"type": "followup", "text": phrase}))
                        except Exception:
                            pass

                    async def send_ws_checkpoint(eval_res_cb, step, tid):
                        try:
                            await websocket.send_text(json.dumps({
                                "type": "checkpoint",
                                "task_id": tid,
                                "step_id": step.get("step_id"),
                                "action_type": eval_res_cb.get("action_type"),
                                "description": eval_res_cb.get("checkpoint_text", ""),
                            }))
                        except Exception:
                            pass

                    asyncio.create_task(stream_engine.execute_plan_task_async(
                        task_id,
                        task_info["checklist"],
                        prompt=prompt_text,
                        tier=tier,
                        on_followup=send_ws_followup,
                        on_checkpoint=send_ws_checkpoint,
                    ))

                    if eval_res.get("requires_checkpoint"):
                        reply_text = f"{ack_phrase} Task #{task_id} created for '{prompt_text}'. Checkpoint: {eval_res['checkpoint_text']}"
                    else:
                        reply_text = f"{ack_phrase} Task #{task_id} created for '{prompt_text}'. Starting execution."

                    await websocket.send_text(json.dumps({"type": "token", "text": reply_text}))
                    await websocket.send_text(json.dumps({
                        "type": "task_created",
                        "task_id": task_id,
                        "title": prompt_text,
                        "checklist": task_info.get("checklist"),
                        "task": task_info,
                        "checkpoint": eval_res,
                    }))
                    asyncio.create_task(memory.background_memory_maintenance(prompt_text, reply_text))
                    await websocket.send_text(json.dumps({"type": "end", "stream_seconds": 0.0}))
                    continue

                mem_ctx = memory.get_memory_context_string(prompt_text)

                # 1. L1 Semantic Vector Cache check
                sem_hit, sem_reply, sem_audio = memory.semantic_cache.get(prompt_text)
                if sem_hit:
                    log_info(f"[WS L1 Semantic Cache Hit]: '{sem_reply[:40]}...'")
                    await websocket.send_text(json.dumps({"type": "token", "text": sem_reply}))
                    if sem_audio:
                        await websocket.send_bytes(sem_audio)
                    asyncio.create_task(memory.background_memory_maintenance(prompt_text, sem_reply))
                    await websocket.send_text(json.dumps({"type": "end", "stream_seconds": 0.0}))
                    continue

                # 2. Microsecond O(1) Identity Interceptor (< 0.05 ms)
                ident_hit, ident_reply = identity_interceptor.intercept_identity_query(prompt_text)
                if ident_hit:
                    log_info(f"[WS Identity Interceptor Hit]: '{ident_reply}'")
                    await websocket.send_text(json.dumps({"type": "token", "text": ident_reply}))
                    pcm = await stream_engine.synthesize_clause(ident_reply)
                    if pcm:
                        await websocket.send_bytes(pcm)
                    asyncio.create_task(memory.background_memory_maintenance(prompt_text, ident_reply))
                    await websocket.send_text(json.dumps({"type": "end", "stream_seconds": 0.0}))
                    continue

                # 3. Check greeting cache for instant response
                is_cached, cached_reply = greeting_cache.check_greeting_cache(prompt_text)
                if is_cached:
                    log_info(f"[WS Greeting Cache Hit]: '{cached_reply}'")
                    await websocket.send_text(json.dumps({"type": "token", "text": cached_reply}))
                    pcm = await stream_engine.synthesize_clause(cached_reply)
                    if pcm:
                        await websocket.send_bytes(pcm)
                    asyncio.create_task(memory.background_memory_maintenance(prompt_text, cached_reply))
                    await websocket.send_text(json.dumps({"type": "end", "stream_seconds": 0.0}))
                    continue

                if intent_router.should_web_search(prompt_text):
                    ack_phrase = ack_layer.select_ack("fast", scenario="web_search")
                    log_info(f"[WS Instant Ack] Web Search Detected: '{ack_phrase}'")
                    await websocket.send_text(json.dumps({"type": "token", "text": ack_phrase + " "}))
                    pcm = await stream_engine.synthesize_clause(ack_phrase)
                    if pcm:
                        await websocket.send_bytes(pcm)

                full_reply = ""
                log_info(f"Starting Stream Engine for: '{prompt_text}'")
                t_stream_start = time.time()
                
                # Wrap stream in a task so it can be cancelled via cancel_stream message
                stream_task = asyncio.create_task(run_stream_engine(prompt_text, mem_ctx, websocket))
                try:
                    await stream_task
                except asyncio.CancelledError:
                    log_info("[WS] Stream task was cancelled")
                    # The cancel_stream handler already sends "end"
                    raise
                except Exception as e:
                    log_info(f"[WS] Stream task error: {e}")
                    raise

    except WebSocketDisconnect:
        log_info("WebSocket Client Disconnected")
    except Exception as e:
        log_info(f"WebSocket Exception: {e}")
        try:
            await websocket.send_text(json.dumps({"type": "error", "error": str(e)}))
        except Exception:
            pass
    finally:
        # Clear active websocket on disconnect
        if websocket.app.state.active_websocket is websocket:
            websocket.app.state.active_websocket = None


async def run_stream_engine(prompt_text: str, mem_ctx: str, websocket: WebSocket) -> None:
    """Run the stream engine and send tokens/audio via websocket. Can be cancelled."""
    full_reply = ""
    t_stream_start = time.time()
    
    # Set streaming flag for proactive guard
    set_response_streaming(True)
    
    try:
        async for item in stream_engine.stream_pipeline(prompt_text, memory_context=mem_ctx):
            if item["type"] == "token":
                full_reply += item["content"]
                await websocket.send_text(json.dumps({"type": "token", "text": item["content"]}))
            elif item["type"] == "audio":
                await websocket.send_bytes(item["content"])
            elif item["type"].startswith("latency"):
                await websocket.send_text(json.dumps(item))
        
        t_stream_end = time.time() - t_stream_start
        asyncio.create_task(memory.background_memory_maintenance(prompt_text, full_reply))
        memory.semantic_cache.put(prompt_text, full_reply, b"")
        log_info(f"Stream Engine Complete in {t_stream_end:.2f}s. Full Reply: '{full_reply}'")

        # Mark pending alerts as delivered after successful stream completion
        try:
            pending_alerts = memory.get_pending_alerts(limit=50)
            for alert in pending_alerts:
                if alert.get("due_at") and alert["due_at"] <= datetime.now(timezone.utc).isoformat():
                    memory.mark_alert_delivered(alert["id"])
        except Exception as e:
            log_info(f"[Pending Alerts] Failed to mark alerts delivered: {e}")

        await websocket.send_text(json.dumps({"type": "end", "stream_seconds": round(t_stream_end, 2)}))
    finally:
        # Clear streaming flag for proactive guard
        set_response_streaming(False)
