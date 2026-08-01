#!/usr/bin/env python3
"""
llama_server_manager.py
Manages the persistent llama-server daemon.
Launches it on startup, health-checks before FastAPI accepts traffic,
and cleanly shuts it down on SIGTERM.
"""
import os
import sys
import time
import signal
import asyncio
import subprocess
import logging
import httpx

logger = logging.getLogger(__name__)

HOME = os.path.expanduser("~")
LLAMA_SERVER_BIN = os.environ.get(
    "LLAMA_SERVER_BIN",
    os.path.join(HOME, "llama.cpp", "build", "bin", "llama-server")
)
LLAMA_MODEL = os.environ.get(
    "LLAMA_MODEL",
    os.path.join(HOME, "models", "qwen2.5-1.5b-instruct-q4_k_m.gguf")
)
LLAMA_HOST = "127.0.0.1"
LLAMA_PORT = int(os.environ.get("LLAMA_PORT", "8080"))
LLAMA_URL = f"http://{LLAMA_HOST}:{LLAMA_PORT}"

_server_proc: subprocess.Popen | None = None


def start_llama_server() -> subprocess.Popen:
    """Launch llama-server as a non-blocking background daemon."""
    if not os.path.exists(LLAMA_SERVER_BIN):
        raise FileNotFoundError(f"llama-server not found at {LLAMA_SERVER_BIN}")
    if not os.path.exists(LLAMA_MODEL):
        raise FileNotFoundError(f"Model not found at {LLAMA_MODEL}")

    # Note: On a 2 vCPU box, reserving both cores for llama-server inference starves
    # FastAPI, embeddings, and Piper TTS of CPU time under concurrent load.
    # We use -t 1 to trade a bit of inference throughput for responsiveness across the rest of the stack.
    cmd = [
        LLAMA_SERVER_BIN,
        "-m", LLAMA_MODEL,
        "-c", "2048",
        "-t", "1",
        "-n", "256",
        "--temp", "0.2",
        "--cont-batching",
        "--host", LLAMA_HOST,
        "--port", str(LLAMA_PORT),
        "--log-disable",
    ]
    print(f"[llama-server] Launching: {' '.join(cmd)}", flush=True)
    proc = subprocess.Popen(
        cmd,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )
    print(f"[llama-server] PID {proc.pid}", flush=True)
    return proc


def stop_llama_server(proc: subprocess.Popen) -> None:
    """Gracefully terminate llama-server."""
    if proc and proc.poll() is None:
        print(f"[llama-server] Stopping PID {proc.pid}...", flush=True)
        proc.terminate()
        try:
            proc.wait(timeout=8)
        except subprocess.TimeoutExpired:
            proc.kill()
        print("[llama-server] Stopped.", flush=True)


async def wait_for_health(retries: int = 60, delay: float = 2.0) -> bool:
    """Poll GET /health until llama-server is ready."""
    print(f"[llama-server] Waiting for health at {LLAMA_URL}/health ...", flush=True)
    async with httpx.AsyncClient(timeout=4.0) as client:
        for attempt in range(retries):
            try:
                r = await client.get(f"{LLAMA_URL}/health")
                if r.status_code == 200:
                    data = r.json()
                    if data.get("status") in ("ok", "no slot available", "loading model"):
                        if data.get("status") == "ok":
                            print(f"[llama-server] Ready after {attempt * delay:.1f}s", flush=True)
                            return True
            except (httpx.ConnectError, httpx.ReadError):
                pass
            await asyncio.sleep(delay)
    print("[llama-server] ⚠️  Health check timed out.", flush=True)
    return False


async def lifespan_startup() -> subprocess.Popen:
    """Called once at FastAPI startup."""
    proc = start_llama_server()
    ready = await wait_for_health()
    if not ready:
        stop_llama_server(proc)
        raise RuntimeError("llama-server failed to become healthy. Check model path.")
    return proc


def lifespan_shutdown(proc: subprocess.Popen) -> None:
    """Called once at FastAPI shutdown."""
    stop_llama_server(proc)
