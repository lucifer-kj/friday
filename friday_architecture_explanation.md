# The Brain of System FRIDAY: A Deep Dive

Friday doesn't use standard, heavy AI frameworks (like LangChain or AutoGen). Instead, it uses a custom **3-Layer Agentic Architecture** built for raw speed and efficiency.

## 1. The Core Architecture: A 3-Layer Brain

1.  **Layer 1 (The Reflexes):** This is the microsecond fast-path. It uses exact matching, simple regex, and semantic caches to answer instantly without thinking. It's like pulling your hand away from a hot stove.
2.  **Layer 2 (The Thinker):** If Layer 1 can't answer, Friday streams the request through a pre-warmed local LLM (Qwen 1.5B via `llama-server`) or falls back to a cloud model (Groq 70B). It streams the text out word-by-word and talks at human speed.
3.  **Layer 3 (The Planner):** For complex multi-step tasks (like sending an email after checking a database), Friday creates an asynchronous "Task" with a checklist. It works on it in the background and can halt for human confirmation before doing anything destructive.

## 2. How the Main Components Work Together

### The Gateway (`main.py`)
This is the front door. `main.py` is a FastAPI server that handles both normal REST requests (HTTP) and real-time WebSockets. When you talk to Friday, the audio is transcribed, and the text arrives here.

### The Microsecond Bouncers
Before waking up the heavy AI models, Friday passes your text through several incredibly fast checkpoints:
*   **The Crisis Gate (`intent_router.is_crisis_query`):** Checks for self-harm keywords in < 0.1ms. If triggered, it instantly returns a hardcoded helpful response.
*   **The Semantic Cache (`memory.SemanticCache`):** Checks if you asked a highly similar question recently. If so, it just replays the exact same text and audio from memory in < 3ms.
*   **The Identity Interceptor (`identity_interceptor.py`):** If you ask "Who are you?" or "What is my name?", it grabs the answer straight from RAM without using the AI model.
*   **The Greeting Cache (`greeting_cache.py`):** Exact matches for "Hello Friday" get an instant pre-synthesized audio reply.

### The Traffic Cop (`intent_router.py`)
If the bouncers let the query through, the `intent_router` looks at the text. Using fast regex rules, it decides:
*   **Execution Mode:** Is this a simple question (`single_shot`), or a complex workflow that needs a checklist (`plan_mode`)?
*   **Tool Triggers:** Should I automatically look up the weather, search the web, or check the system clock before answering?
*   **Model Routing:** Can the small, fast local model (Qwen 1.5B) handle this, or does it need the big brain (Groq 70B)?

### The Stream Engine (`stream_engine.py`)
This is the real magic of Friday's conversational feel.
*   It builds a massive "System Prompt" containing Friday's personality, the current time, your recent conversation history, and any automatic tool results (like a web search it just ran in the background).
*   It streams the AI's response token-by-token.
*   **Crucially:** As tokens come in, it buffers them until it hits punctuation (like a period or comma). Once it has a full "clause", it immediately sends that chunk of text to the Text-to-Speech engine (`Piper TTS`).
*   This means Friday starts *speaking* the first half of a sentence while the AI is still *thinking* of the second half.

### Hybrid Memory (`memory.py`)
Friday's memory isn't just a simple text log; it uses an SQLite database with two types of search:
*   **FTS5 (Full Text Search):** Finds exact words (great for finding a specific invoice number or IP address).
*   **Vector Search:** Converts ideas into numbers (embeddings) to find *conceptually* similar things (e.g., matching "my dog" with "user's pet").
*   It combines both scores using Reciprocal Rank Fusion to pull the perfect context into the prompt before Friday speaks.

### Identity & Persona (`identity_manager.py`)
Friday tracks two entities: Herself and You.
*   It loads your name and preferred title ("Sir", "Boss") into RAM.
*   It dynamically injects "Social Rules" into the AI prompt (e.g., "Address the user as Sir. Read the room: recognize sarcasm, drop the banter if they are stressed.")

## 3. What Makes Friday Unique?

1.  **Sub-Millisecond Routing:** Most AI agents take seconds just to decide what tools to use. Friday uses deterministic regex and caching to make routing decisions in microseconds.
2.  **Streaming Speculative Execution:** Friday doesn't wait for tools to finish to start talking. She uses filler words (Ack phrases like "On it." or "Checking.") while tools run in the background.
3.  **Human-in-the-Loop Safety:** Destructive actions (like sending an email or deleting data) are classified as `external_irreversible`. Friday pauses the task and explicitly asks you for confirmation ("Proceed?") before pulling the trigger.
4.  **Local-First Hybrid Inference:** By keeping a tiny, highly-quantized LLM (Qwen 1.5B) running constantly in memory alongside the FastAPI server, simple queries cost zero API credits and happen instantly.

In short, Friday feels alive because she treats conversation as a real-time stream of clauses rather than a turn-based exchange of big text blocks, all backed by ultra-fast, hardcoded reflexes.
