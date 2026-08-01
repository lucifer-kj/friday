# 🤖 System FRIDAY: Master Manifest & Architecture Spec

Definitive operational spec, architecture mapping, and tool registry for **System FRIDAY**.

---

## 1. Core Operating Architecture & 3-Layer Lightweight Agentic Framework

System FRIDAY rejects heavy agent frameworks (LangGraph, CrewAI, AutoGen) to maintain sub-millisecond routing and zero dependency overhead. Instead, it operates on a **3-Layer Lightweight Architecture**:

```
┌────────────────────────────────────────────────────────────────────────┐
│ Layer 1 (Active): Explicit State Machine & Intent Directed Graph       │
│ Router (intent_router.py) -> ToolExecutor (tool_executor.py) ->        │
│ CheckpointGate (checkpoint_rules.py) -> Synthesizer (stream_engine.py) │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
┌──────────────────────────────────▼─────────────────────────────────────┐
│ Layer 2 (Active): Stream-Through Speculative Classification            │
│ Fast intent classification + token/audio stream interleaving          │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
┌──────────────────────────────────▼─────────────────────────────────────┐
│ Layer 3 (Deferred): Actor-Based Isolation (asyncio.Task + Queue)       │
│ Gated behind future requirement for concurrent multi-tool step tasks    │
└────────────────────────────────────────────────────────────────────────┘
```

### Core Execution Pipeline
* **High-Efficiency Gateway:** Python `asyncio` + FastAPI (`api/main.py`) handles request routing, WebSocket streams, memory indexing, and token synthesis with < 500 MB RAM idle usage.
* **Pre-Warmed LLM Inference Daemon:** Local `llama-server` (`qwen2.5-1.5b-instruct-q4_k_m.gguf` @ 2 threads) runs on `127.0.0.1:8080` for instant local inference.
* **Cloud Reasoning Fallback:** Complex requests route to Groq API (`llama-3.3-70b-versatile`) via `groq_client.py` with sanitized headers (`User-Agent` wiped).
* **In-Memory Voice Synthesis:** Piper TTS ONNX model (`en_GB-jenny_dioco-medium.onnx` @ 22050Hz PCM) pre-loaded for sub-second clause-buffered speech synthesis.
* **Real-Time System Clock Context:** Every request automatically injects host timestamp metadata (`[SYSTEM CLOCK & ENVIRONMENT]\nCURRENT DATE & TIME: {datetime}`) to guarantee accurate temporal grounding.

---

## 2. Dynamic Liquid Glass UI & Client Interface

* **ElevenLabs WebGL Shader Orb:** Authentic 3D WebGL amplitude/noise shader orb reacting dynamically to 5 agent states (`idle`, `listening`, `processing`, `talking`, `awaiting_confirmation`).
* **Monochrome Liquid Glassmorphism:** Deep dark theme (`#09090b`) with backdrop-blur frosted glass cards (`bg-white/5 border-white/5 backdrop-blur-md`).
* **Audio-Synced Incremental Text Reveal:** Transcription streams word-by-word at human speech speed (~220ms/word) during `talking` state and instantly catches up on completion or interruption.
* **Instant Processing Loader:** Transitioning to `processing` state immediately replaces previous turn transcriptions with an animated three-dot cyan loader.
* **Mobile Touch Hygiene & Mutex Lock:** Uses `e.preventDefault()` to eliminate browser synthetic double-clicks, supported by an atomic `isTransitioningRef` mutex lock in `useFridaySocket.ts`.

---

## 3. Registered Tool Registry (12 Core Tools)

All tools enforce strict schema validation, 10.0-second hard timeouts, and audit logging to SQLite `tool_calls`:

| Tool Name | Type | Description / Output |
| :--- | :--- | :--- |
| `datetime_provider` | Stdlib | Returns current system ISO timestamp, formatted date, time, and weekday. |
| `safe_calculator` | Pure Python | AST-based math parser for safe arithmetic without code side-effects. |
| `system_status` | System | Retrieves RAM, CPU, disk usage, top processes, and active scheduled cron jobs. |
| `web_search` | External API | Performs live web searches via TinyFish API for real-time data. |
| `get_weather` | REST API | Fetches live weather forecasts via Open-Meteo API. |
| `unit_converter` | Pure Python | Converts temperature (C/F), mass (kg/lbs), and length (m/ft, km/mi). |
| `regex_extractor` | Stdlib | Extracts regex matches (emails, order IDs, invoice numbers) from text. |
| `json_validator` | Stdlib | Validates and parses JSON payloads. |
| `list_tasks` | SQLite DB | Queries pending/active tasks from `memory.db`. |
| `create_task` | SQLite DB | Creates a new task with priority and due date. |
| `search_memory` | SQLite FTS5+Vec | Performs hybrid keyword + vector semantic search across user notes. |
| `run_command` | Sandboxed Shell | Executes shell commands in a non-persistent subshell with resource limits. |

---

## 4. Edge-Case Safety & Invariant Guards

1. **Network HTTP Abort on Interruption:** Interruption triggers `asyncio.CancelledError`, explicitly closing the outbound `httpx` socket stream to save API quota.
2. **State-Level Mutex Lock:** Prevents PTT double-trigger race conditions during state transitions.
3. **10.0-Second Tool Timeout Alignment:** Enforces a single 10s timeout standard in `tool_executor.py`.
4. **Resumable Task State:** Background plan-mode tasks persist checklist progress in SQLite (`tasks.checklist_json`), surviving connection drops.
5. **Human Checkpoint Gates:** Irreversible actions (financial sends, deletions) halt execution in `checkpoint_rules.py` until confirmed by user.

---

## 5. System Latency Benchmarks

Tested on live `friday-server` DigitalOcean node (2 vCPU / 4 GB RAM):

| Test Scenario | 1st Token / Ack | Total Stream Time | Routing Path |
| :--- | :--- | :--- | :--- |
| **Greeting Cache** (*"hello Friday"*) | **`0.051s`** (51 ms) | `0.572s` | Fast-Path Match |
| **DateTime Query** (*"what date is it"*) | **`0.048s`** (48 ms) | `0.312s` | `datetime_provider` + Qwen |
| **Stream-Through Search** (*"weather in Tokyo"*) | **`0.133s`** (133 ms) | `0.452s` | Auto Web Search + Qwen |
| **Plan-Mode Task** (*"send email to Nabil"*) | **`0.004s`** (4 ms) | `0.373s` | Router + SQLite Task State |
| **Task Status Query** (*"where are we on invoice"*) | **`0.006s`** (6 ms) | `0.092s` | SQLite Checklist Lookup |

---

## 6. Codebase Architecture

```
friday/
├── SYSTEM_FRIDAY_MASTER_MANIFEST.md   # Master Operational Spec & Architecture
├── README.md                          # Quickstart & Developer Overview
├── .env                               # Environment Variables
├── api/
│   ├── main.py                        # FastAPI Gateway & REST/WS Endpoints
│   ├── memory.py                      # FTS5 + Vector Hybrid Storage (memory.db)
│   ├── stream_engine.py               # Token Streamer, Clock Context & Piper TTS
│   ├── intent_router.py               # <1ms Intent Classifier & Auto-Tool Dispatcher
│   ├── tool_registry.py               # 12 JSON-Schema Registered Tools
│   ├── tool_executor.py               # Secure Sandboxed Tool Execution Engine
│   ├── checkpoint_rules.py            # Safety Action Gates & Human Checkpoints
│   ├── ack_layer.py                   # Dynamic Latency-Aware Acknowledgment Phrases
│   ├── scheduler.py                   # Async Cron Job Loop
│   ├── groq_client.py                 # Async Groq API Client with Cancellation Abort
│   ├── identity_manager.py            # Dual-Entity State & Persona Management
│   ├── identity_interceptor.py        # Microsecond Fast-Path Interceptor
│   ├── greeting_cache.py              # Instant Audio Cache
│   ├── speech_cleaner.py              # Speech Regex Normalizer
│   └── n8n_bridge.py                  # Automation Webhook Bridge
└── client-next/                       # Next.js 16 Production Frontend
    ├── src/app/                       # App Router & Main Layout
    ├── src/components/views/          # DashboardView, VoiceLabView, LogsView, etc.
    ├── src/components/ui/orb.tsx      # ElevenLabs WebGL Three.js Shader Orb
    └── src/hooks/useFridaySocket.ts   # WebSocket Stream, STT & Mutex Hook
```
