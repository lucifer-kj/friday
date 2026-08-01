# 🤖 System FRIDAY — Autonomous Voice & Multi-Tool Agent Platform

System FRIDAY is an ultra-fast, lightweight voice-first AI assistant built on a **3-Layer Agentic Architecture**, featuring sub-100ms response times, real-time WebGL shader visualization, 12 registered tools, hybrid vector search memory, and human-in-the-loop safety gates.

---

## 🌟 Key Features

* **3-Layer Agentic Architecture**: Sub-millisecond intent routing (`intent_router.py`), stream-through speculative tool execution, and deferred actor isolation.
* **Voice-First WebGL Interface**: Authentic ElevenLabs-style 3D WebGL shader Orb with half-duplex Web Audio API streaming, push-to-talk (Spacebar/Touch), and smooth word-by-word transcription synchronization.
* **12 Built-In Tools**: AST-safe math calculator, datetime provider, Open-Meteo weather API, regex extractor, unit converter, system vitals monitor, SQLite hybrid search, sandboxed command execution, and live web search.
* **Temporal & Entity Grounding**: Real-time system clock context automatically injected on every prompt, paired with SQLite FTS5 + BAAI/bge-small-en-v1.5 vector hybrid memory.
* **Safety & Invariant Gates**: Action-based checkpointing (`checkpoint_rules.py`) for financial/email actions, 10-second hard tool execution ceilings, and network-level HTTP stream cancellation aborts.

---

## 🏗️ Core Architecture Overview

```
                        ┌───────────────────────────────┐
                        │ Next.js 16 WebGL Client UI   │
                        │ (Orb + Speech Recognition)    │
                        └──────────────┬────────────────┘
                                       │ WebSocket / REST
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ FastAPI Gateway (api/main.py)                                               │
├───────────────────────────────┬─────────────────────────────┬───────────────┤
│ <1ms Intent Router            │ 12 Tool Registry            │ System Clock  │
│ (intent_router.py)            │ (tool_registry.py)          │ Context       │
└──────────────┬────────────────┴──────────────┬──────────────┴───────┬───────┘
               │                               │                      │
               ▼                               ▼                      ▼
┌──────────────────────────────┐ ┌───────────────────────────┐ ┌──────────────┐
│ Local Qwen 1.5B Daemon       │ │ Sandboxed Tool Executor   │ │ SQLite DB    │
│ (llama-server :8080)         │ │ (10s Hard Timeout)        │ │ (notes, FTS5)│
└──────────────┬───────────────┘ └───────────────────────────┘ └──────────────┘
               │
               ▼
┌──────────────────────────────┐
│ Piper TTS In-Memory Synthesis│
│ (Sub-150ms WAV PCM Stream)   │
└──────────────────────────────┘
```

---

## 🛠️ Registered Tools

1. `datetime_provider`: Real-time system date, time, weekday, and ISO timestamp.
2. `safe_calculator`: AST-based safe python arithmetic.
3. `system_status`: Server RAM, CPU load, disk usage, top memory processes, and active cron jobs.
4. `web_search`: Live web search snippets via TinyFish API.
5. `get_weather`: Live weather forecasts via Open-Meteo REST API.
6. `unit_converter`: Temperature, mass, and length unit conversions.
7. `regex_extractor`: Pattern extraction for emails, order IDs, and invoice numbers.
8. `json_validator`: Payload validation and parsing.
9. `list_tasks`: Pending/active task status retrieval from SQLite DB.
10. `create_task`: Task creation with priority and due dates.
11. `search_memory`: FTS5 exact keyword + vector semantic search across user notes.
12. `run_command`: Sandboxed non-persistent shell command execution.

---

## ⚡ Quickstart & Local Development

### 1. Requirements
* Node.js v18+ & `pnpm`
* Python 3.10+
* Local `llama-server` or `GROQ_API_KEY` in `.env`

### 2. Backend Setup
```bash
# Set up Python virtual environment
python -m venv venv
source venv/bin/activate  # Or venv\Scripts\activate on Windows

# Install dependencies
pip install -r api/requirements.txt

# Start FastAPI Engine
python api/main.py
```

### 3. Frontend Setup
```bash
cd client-next
pnpm install
pnpm dev
```
Open `http://localhost:3000` in your browser.

---

## 🚀 Deployment Commands (`friday-server`)

```bash
# SCP Backend & Build Files
scp api/*.py friday-server:~/friday_engine/api/
scp -r client-next/out/* friday-server:~/friday_engine/client-next/out/

# Service Control
ssh friday-server "sudo systemctl restart friday-engine"
ssh friday-server "sudo journalctl -u friday-engine -f"
```

---

## 📄 License & Manifest

For complete architectural specifications, latency benchmarks, and component mappings, refer to [SYSTEM_FRIDAY_MASTER_MANIFEST.md](file:///c:/Users/USER/Documents/Builds/friday/SYSTEM_FRIDAY_MASTER_MANIFEST.md).
