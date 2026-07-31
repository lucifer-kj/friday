# 🤖 System FRIDAY: Master Manifest & Architecture Spec

Definitive operational spec and component mapping for **System FRIDAY**.

---

## 1. Core Operating Architecture

### ⚡ Async Python Gateway & Lightweight Inference
* **High Efficiency Gateway:** Python `asyncio` + FastAPI (`api/main.py`) handles request routing, WebSocket connections, memory indexing, and token streaming with low idle memory (< 500 MB RAM).
* **Pre-Warmed LLM Inference Daemon:** Local `llama-server` daemon (`qwen2.5-1.5b-instruct-q4_k_m.gguf` @ 2 threads) runs on `127.0.0.1:8080` for instant local inference.
* **Privacy-Scrubbed Cloud Reasoning:** Complex requests route to Groq API (`llama-3.3-70b-versatile`) via `groq_client.py` with sanitized headers (`User-Agent` wiped).
* **In-Memory Voice Synthesis:** Piper TTS ONNX model (`en_GB-jenny_dioco-medium.onnx` @ 22050Hz PCM) pre-loaded in memory for sub-second clause-buffered speech synthesis.
* **Speech Normalization:** `speech_cleaner.py` strips markdown, code blocks, bullet points, and normalizes symbols for voice synthesis.

---

## 2. Voice & Client Interface

* **Browser Native STT (`webkitSpeechRecognition`):** Transcribes user speech locally on the browser client in real-time (**0.00s server STT delay**).
* **Spacebar Push-To-Talk (PTT) & Orb Tap-To-Talk (TTT):** Speech buffer accumulates transcripts during key hold, with Web Audio synthesized start/stop beeps and automatic microphone stream release to prevent Chrome recording indicators.
* **Half-Duplex Mutual Exclusion:** Mutes microphone listening during TTS audio output.

---

## 3. Server Footprint & Constraints

* **Hardware Ceiling:** 2 vCPUs / 4,000 MB RAM on DigitalOcean node.
* **Target Memory Allocation:**
  - `llama-server` (Qwen 1.5B): ~1.89 GB RSS
  - `uvicorn` (FastAPI / Piper / Memory): ~470 MB RSS
  - Available Free Memory: > 1.6 GB

---

## 4. Subagent & Execution Sub-Systems (Recent Updates)

* **Plan-Mode vs. Single-Shot Router:** `< 1ms` Regex-based intention classifier (`api/intent_router.py`). Determines if a query should be executed instantly or broken down into asynchronous steps.
* **Resumable State Machine:** SQLite-backed `tasks` table handling background task progression.
* **Checkpoint Safety Gates:** Action-based checkpointing in `api/checkpoint_rules.py`. Irreversible actions (like sending emails/invoices) halt the pipeline and require explicit user approval.
* **Latency-Aware Acknowledgment Layer:** Pre-sends audio ACKs (e.g., "Checking that for you...") over WebSockets to eliminate dead air during execution (`api/ack_layer.py`).
* **Stream-Through Single-Turn Search:** Uses the local Qwen model to instantly synthesize live web search results injected into the prompt context, bypassing Groq to save costs.
* **Cron Task Scheduler:** Lightweight `asyncio` background loop running every 30 seconds for scheduled jobs (`api/scheduler.py`).
* **Tool Registry & Executor:** Sandboxed `tool_executor` with a 10-second hard timeout for secure command execution.

---

## 5. Server Operation & Access Commands (friday-server)

* **SSH Remote Access:** `ssh friday-server`
* **SCP Deploy Code:** `scp api/*.py friday-server:~/friday_engine/api/`
* **Start/Restart Service:** `ssh friday-server "sudo systemctl restart friday-engine"`
* **Stop Service:** `ssh friday-server "sudo systemctl stop friday-engine"`
* **Check Status:** `ssh friday-server "sudo systemctl status friday-engine"`
* **View Logs:** `ssh friday-server "sudo journalctl -u friday-engine -f"`
* **Test API Health:** `ssh friday-server "curl -s http://127.0.0.1:8000/status"`

---

## 6. Recent System Latency & Robustness Benchmarks

Tested on live `friday-server` DigitalOcean node (2 vCPU / 4 GB RAM) with 100% PASS rate across all query types:

| Test Category | WebSocket 1st Ack / Token | Total Stream Time | Audio Payload | Architecture Path |
| :--- | :--- | :--- | :--- | :--- |
| **Identity Fast-Path** (*"what is your name?"*) | **`0.138s`** (138 ms) | `0.833s` | 203 KB WAV | Microsecond Interceptor |
| **Greeting Cache** (*"hello Friday"*) | **`0.051s`** (51 ms) | `0.572s` | 132 KB WAV | Microsecond Exact Match |
| **Stream-Through Web Search** (*"famous places in Shillong"*) | **`0.133s`** (133 ms) | `0.252s` *(L1 hit)* | 1.01 MB WAV | Auto Web Search + Qwen 1.5B |
| **Simple Web Search** (*"who won the world cup"*) | **`0.049s`** (49 ms) | `0.119s` *(L1 hit)* | 419 KB WAV | Auto Web Search + Qwen 1.5B |
| **Plan-Mode Irreversible** (*"send email to Nabil"*) | **`0.004s`** (4 ms) | `0.373s` | Instant Ack | Router + SQLite Task State |
| **Plan-Mode Bulk Query** (*"outstanding from clients"*) | **`0.005s`** (5 ms) | `0.158s` | Instant Ack | Router + SQLite Task State |
| **Task Status Query** (*"where are we on invoice"*) | **`0.006s`** (6 ms) | `0.092s` | Direct State | SQLite Checklist Lookup |
| **Complex Q&A / Math** (*"calculate compound interest"*) | **`0.069s`** (69 ms) | `0.129s` *(L1 hit)* | 714 KB WAV | Local Qwen 1.5B / Groq |

### ⚡ TTS & Latency Optimization Guidelines
1. **WebSocket First**: Client applications should prioritize the `/ws` connection. Audio bytes stream in real-time as sentence PCM chunks, allowing speech playback to start within **~100–150ms**.
2. **Local LLM Timeout Guard**: `stream_engine.py` enforces a 10s connection/stream ceiling on local `llama-server`. If local Qwen stalls, it automatically triggers an immediate fallback to Groq 70B so the user never experiences dead air.

---

## 7. Codebase Structure

```
friday/
├── SYSTEM_FRIDAY_MASTER_MANIFEST.md   # System Spec & Architecture
├── .env                               # Environment Configuration
├── api/
│   ├── main.py                        # FastAPI Server & Request Gateway
│   ├── memory.py                      # FTS5 + Vector Hybrid Search & Typed Tables
│   ├── memory.db                      # SQLite Persistent Database
│   ├── stream_engine.py               # Token Streaming & Piper Audio Pipeline
│   ├── llama_server_manager.py        # Pre-Warmed LLM Daemon Manager
│   ├── groq_client.py                 # Async Groq API Client
│   ├── identity_manager.py            # Dual-Entity State & Honorific Rules
│   ├── identity_interceptor.py        # Microsecond O(1) Fast-Path Interceptor
│   ├── intent_router.py               # Intent & Model Routing Rules
│   ├── greeting_cache.py              # Instant Greeting Cache
│   ├── ack_layer.py                   # Dynamic Acknowledgment Phrase Selection
│   ├── checkpoint_rules.py            # Safety Action Gates
│   ├── scheduler.py                   # Async Cron Job Loop
│   ├── tool_registry.py               # JSON-Schema Tool Registry
│   ├── tool_executor.py               # Secure Tool Dispatcher
│   ├── speech_cleaner.py              # Speech Regex Normalizer
│   └── n8n_bridge.py                  # Automation Webhook Bridge
├── client/
│   └── index.html                     # WebGL 3D Fluid Orb, PTT & Audio Interface
└── scripts/
    └── boot.sh                        # Service Boot Script
```
