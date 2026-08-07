# System FRIDAY: Architecture Analysis, Weaknesses & Improvements

While System FRIDAY's 3-Layer Agentic Architecture is highly optimized for sub-millisecond response times and lightweight execution, this design introduces several trade-offs. Below is an analysis of its current weaknesses and the agreed-upon architectural blueprint required to fix them.

## 1. Architectural Weaknesses

### A. Brittle Intent Routing (Layer 1)
- **Regex Dependency:** The `intent_router.py` relies heavily on hardcoded regular expressions to classify intents (e.g., `_RE_SEND_ACTION`).
- **Impact:** Phrasing variations might misclassify complex queries. For example, "What happens if I click send?" might trigger the `_RE_SEND_ACTION` regex, incorrectly classifying a read-only query as an `external_irreversible` action.

### B. Scalability of the "System Prompt" Injection
- **Context Window Bloat:** The `stream_engine.py` constructs the system prompt dynamically by injecting temporal context, identity state, active skills, recent history, and tool results (like full web search snippets).
- **Impact:** As conversation history and tool outputs grow, this can quickly consume the LLM's context window, increasing latency and cost, or causing the model to forget core identity rules.

### C. Hardcoded Tool Execution (Layer 2)
- **Rigid Tool Integration:** The auto-tool dispatching logic is hardcoded directly into the `stream_engine.py` pipeline, delaying the "Time to First Token" (TTFT) while waiting for tool execution to complete.

### D. Concurrency and Async Bottlenecks
- **Synchronous Operations in Async Contexts:** While the API is built on FastAPI (`asyncio`), the database operations in `memory.py` use standard, synchronous `sqlite3` calls.
- **Impact:** Under heavy concurrent load, synchronous database operations (especially during FTS5 or vector searches) block the event loop, degrading latency.

## 2. Refined Architectural Blueprint (Required Improvements)

### A. Ternary Semantic Routing (The "Middle Band")
- **Shift to Embeddings with a Fallback:** Replace brittle regex-based routing with Semantic Routing using fast embeddings (e.g., `BAAI/bge-small-en-v1.5`).
- **Ternary Logic:** Establish three confidence bands:
    1.  **Match (e.g., > 0.90):** Confidently execute the intended path.
    2.  **Ambiguous (e.g., 0.75 - 0.90):** Do not silently pick a path. Fast-path to a small local LLM (Qwen 1.5B) with a JIT prompt to disambiguate the intent (e.g., "Did the user mean to send an email? YES/NO"), or ask the user for clarification.
    3.  **Miss (e.g., < 0.75):** Treat as normal conversational input.
- **Per-Intent Tuning:** Strict thresholds for irreversible actions (e.g., `0.92` for sending emails) and looser thresholds for harmless actions (e.g., `0.75` for checking weather).

### B. The "Holy" Regex Gate for Safety
- **Isolate Safety Criticality:** Safety checks (like `is_crisis_query` or destructive action safeguards) **must not** rely on probabilistic embeddings.
- **Strict Implementation:** Keep crisis detection as a parallel, independent, over-sensitive keyword+regex gate at Layer 0. It must remain deterministic and fully auditable.

### C. Speculative Tool Execution & Graceful Pivoting
- **Background Execution:** Trigger non-destructive tools (like `get_weather`) in the background the moment a high-confidence semantic match occurs, allowing the LLM to instantly start speaking filler phrases ("Let me check...").
- **The Cancellation Path (Pivot):** If the tool result returns, but the LLM realizes mid-stream it misrouted (e.g., it speculated weather, but the user wanted a "Sky TV" lookup), the system must pivot gracefully.
- **Interrupt Mechanism:** The LLM outputs a control token (`<|interrupt|>`), the backend halts the TTS audio, and the LLM seamlessly corrects itself ("Actually, let me check your subscriptions instead.").

### D. Pinning Identity (Combating Summarization Drift)
- **Separate Episodic from Semantic Memory:** Implement an async background job to summarize the `WorkingMemory` (Episodic) to prevent context bloat.
- **Structured Pinning:** Do not let summarizers compress critical identity facts. Pin user names, preferred titles, and explicit corrections ("Actually, spell my name X") in a separate Key-Value `EntityState` store that is *always* injected verbatim at the top of the prompt.

### E. Routing Observability (The Trace Paper Trail)
- **Structured Decision Logging:** Introduce a lightweight `X-Friday-Trace` object attached to every single turn.
- **Audit Trail:** Log every probabilistic decision (e.g., `[Crisis: False] -> [SemanticRoute: 'send_email' @ 0.88 (Ambiguous)] -> [Disambiguation: Qwen 1.5B -> False] -> [Final Route: single_shot]`). Store this in a dedicated `traces` table in SQLite to ensure the multi-tiered routing system is fully debuggable when things go wrong in production.
- **Asynchronous Database:** Migrate `memory.py` to use `aiosqlite` to prevent these trace logs and other heavy DB operations from blocking the main event loop.