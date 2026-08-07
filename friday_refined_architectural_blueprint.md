# System FRIDAY: Refined Architectural Blueprint

This document outlines the detailed architectural blueprint for upgrading System FRIDAY. The goal is to move from brittle "dumb speed" (hardcoded regex, synchronous databases) to "smart speed" (semantic routing, speculative execution, async I/O) without sacrificing the sub-millisecond latency or the deterministic safety guarantees of the current system.

## 1. Ternary Semantic Routing (The "Middle Band")

The current `intent_router.py` relies heavily on hardcoded regular expressions. While fast, this is brittle and scales poorly. The replacement is a Semantic Router built on local, fast embeddings, structured with a ternary (three-band) confidence logic.

### Mechanism
1.  **Embedding:** When a user prompt arrives, it is embedded using `BAAI/bge-small-en-v1.5` (via `fastembed` running in ONNX/C++ on CPU). This takes `< 5ms`.
2.  **Cosine Similarity:** The prompt embedding is compared against a predefined set of "Intent Anchors" (e.g., an embedding representing "User wants to send an email").
3.  **Ternary Confidence Bands:**
    *   **Match (High Confidence):** (e.g., Similarity > `0.90`) The router confidently executes the intended path (e.g., triggers the `send_email` plan_mode).
    *   **Ambiguous (The Middle Band):** (e.g., Similarity `0.75 - 0.90`) The router is unsure. It *does not* guess. Instead, it fast-paths to the local Qwen 1.5B model with a JIT prompt to disambiguate: `"The user said [X]. Did they mean to [execute intent Y]? Answer YES or NO."` Alternatively, it triggers a clarifying question to the user.
    *   **Miss (Low Confidence):** (e.g., Similarity < `0.75`) The router treats the prompt as standard conversational input (`single_shot`).

### Per-Intent Tuning
The thresholds for these bands must be tunable per-intent.
*   **Harmless Actions:** (e.g., `get_weather`) can have a loose threshold (Match > `0.75`). A false positive just results in an unprompted weather report.
*   **Irreversible Actions:** (e.g., `send_invoice`) require a strict threshold (Match > `0.92`). A false positive is unacceptable.

## 2. The "Holy" Regex Gate for Safety

Probabilistic systems (like embeddings and LLMs) introduce fuzzy boundary failures. For safety-critical operations, this is unacceptable.

### Mechanism
*   **Layer 0:** The `is_crisis_query` and other destructive action safeguards (like legal compliance or explicit deletions) **must remain** as parallel, independent, over-sensitive keyword+regex gates.
*   **Execution Order:** These regex gates run *before* the semantic router is even instantiated.
*   **Why:** Regex matching is deterministic, auditable, and its failure modes are well-understood. If an embedding model updates, a threshold might subtly shift, silently breaking a probabilistic safety net.

## 3. Speculative Tool Execution & The Graceful Pivot

To solve the "Time to First Token" (TTFT) problem caused by waiting for tools (like web search) to finish before the LLM speaks, we will implement speculative execution.

### Mechanism
1.  **Background Trigger:** When the Semantic Router hits a **Match (High Confidence)** for a non-destructive tool, it triggers the tool execution in the background immediately.
2.  **Instant Filler:** Simultaneously, the prompt is passed to the LLM. The LLM instantly starts speaking an acknowledgment or filler phrase ("Let me check the sky for you...").
3.  **Mid-Stream Injection:** As the LLM speaks the filler, the background tool finishes. The result is injected mid-stream into the LLM's context, allowing it to seamlessly continue ("...it looks like it's 72 degrees and sunny.").

### The Cancellation Path (The Pivot)
If a mismatch occurs (e.g., the tool speculatively fetches weather, but the LLM realizes mid-stream the user wanted "Sky TV" subscription details), the system must recover gracefully without sounding foolish.
1.  **Interrupt Token:** The LLM outputs a specific control token (e.g., `<|interrupt|>`).
2.  **Audio Halt:** The backend detects the token and instantly sends a stop signal to the TTS engine (Piper/ElevenLabs), cutting the audio mid-sentence.
3.  **The Pivot:** The LLM seamlessly corrects itself: *"Actually, let me look up your subscription details instead."*

## 4. Pinning Identity (Episodic vs. Semantic Memory)

Stuffing raw conversation history and large tool outputs into the context window causes bloat, increasing latency and causing the LLM to "forget" core instructions (like the user's name).

### Mechanism
*   **Rolling Summarization (Episodic Memory):** An async background job periodically (e.g., every 5 turns) summarizes the `WorkingMemory` (the raw conversation log) into a dense paragraph and flushes the raw logs.
*   **Structured Pinning (Semantic Facts):** Summarizers often drop specific details in favor of general vibes. To prevent "identity drift", explicit facts (user name, preferred title, specific corrections like "spell my name X") are pinned outside the summarization loop.
*   **Injection:** These pinned facts are stored in a Key-Value `EntityState` store and are *always* injected verbatim at the very top of the system prompt, ensuring the persona remains consistent regardless of the conversation length.

## 5. Routing Observability (The Trace Paper Trail)

A multi-tiered, probabilistic routing system (Cache -> Regex Gate -> Semantic Router -> Disambiguation LLM -> Final Route) is nearly impossible to debug in production without a paper trail.

### Mechanism
*   **Structured Logging:** Introduce a lightweight `X-Friday-Trace` object attached to every single conversation turn.
*   **The Trace:** It logs the exact path taken: `[Crisis: False] -> [Cache: Miss] -> [SemanticRoute: 'send_email' @ 0.88 (Ambiguous)] -> [Disambiguation: Qwen 1.5B -> False] -> [Final Route: single_shot]`.
*   **Storage:** This structured log is written to a dedicated `traces` table in SQLite. When an unexpected response occurs, developers have a deterministic record of every probabilistic decision made.

## 6. Asynchronous Database Access

The current system uses synchronous `sqlite3` calls. Under heavy load, tasks like FTS5 or Vector searches block the FastAPI event loop, causing latency spikes and audio stuttering.

### Mechanism
*   **Migration:** Refactor `memory.py` to use `aiosqlite`.
*   **Benefit:** This wraps SQLite calls in async generators, yielding control back to the event loop during disk I/O. The system can handle multiple WebSockets, audio streams, and background tasks simultaneously, ensuring butter-smooth UX and maintaining the sub-millisecond latency target. Heavy CPU-bound tasks (like `fastembed` math) should be offloaded using `asyncio.to_thread()`.
