# FRIDAY — Complex Task Scenario Catalog

Purpose: enumerate the query shapes that require multi-step agentic handling
(as opposed to a single LLM call), and break each into its component tasks.
This is the reference FRIDAY's planner checks against when deciding: single-shot
reply vs. plan-and-execute.

Every scenario below follows the same skeleton:
QUERY → ENTITY RESOLUTION → DATA GATHERING → INFERENCE/PLANNING →
CONFIRMATION CHECKPOINT(S) → TOOL EXECUTION → LOGGED RESULT

---

## Scenario 1: "Send an invoice email to Nabil about the dues, using my brand theme as usual"

**Task type:** Multi-source lookup + templated generation + external send + preference learning

1. **Entity resolution** — "Nabil" is ambiguous. Query client table (FTS + fuzzy match)
   for name matches. If exactly one match → proceed with low-confidence flag noted.
   If multiple/no match → this becomes a checkpoint question, not a guess.
2. **Data gathering (parallel, not sequential)**
   - Client table → contact record (email, company, billing contact name)
   - Payment/invoice table → outstanding dues, amount, due date, invoice number
   - Brand asset store → last-used theme reference (PDF/HTML/logo/colors)
3. **Inference** — cross-check: does this client have exactly one outstanding
   balance, or several? If several, that's a checkpoint, not an assumption.
4. **Confirmation checkpoint(s)** — batched into one message where possible, not
   sequential prompts:
   > "You mean Nabil, founder of Naaz Book Depot — ₹X due on [date]? Use your
   > usual brand theme?"
5. **Tool execution** — compose email from template + brand assets, send via
   Gmail tool call.
6. **Preference write-back** — log that "usual theme" = this asset, so next time
   the theme question is skipped unless the user has multiple themes in rotation
   (see Scenario 6 on preference learning).
7. **Logged result** — task row updated to complete, invoice-sent timestamp,
   message-id stored for future reference ("did I send that invoice?").

**Why this needs planning, not one-shot:** three separate data sources must
agree before an external, irreversible action (sending email) happens.

---

## Scenario 2: "What's outstanding from all my clients this month, and draft reminders for anyone overdue by 2+ weeks"

**Task type:** Bulk query + conditional branching + batch draft generation (no send)

1. Query payment table, filter by due_date + status = unpaid.
2. Compute overdue duration per row.
3. Branch: >=14 days overdue → draft reminder; <14 days → list only, no draft.
4. Generate N drafts using brand theme + per-client tone preference if learned.
5. **Checkpoint** — present drafts as a reviewable list, NOT auto-sent. This
   scenario should never skip confirmation; batch financial communication is
   high-stakes by default regardless of learned preference.
6. On approval (can be "approve all" or per-item), execute sends.
7. Log each send individually, not as one bulk transaction, so partial failure
   is recoverable.

**Why this needs planning:** N-way fan-out with a hard confirmation gate before
any external send, plus partial-failure recovery.

---

## Scenario 3: "Find me the best current rate for a business loan and summarize the requirements"

**Task type:** Web research + guided extraction + synthesis

1. Web search (multiple queries, not one — rates, eligibility, docs required).
2. Extraction — pull structured facts (rate range, tenure, required documents)
   from top sources, paraphrased per copyright constraints, not scraped verbatim.
3. Cross-check — if sources disagree meaningfully, surface the disagreement
   rather than silently picking one.
4. Synthesis into a short brief.
5. **No confirmation checkpoint needed** — this is read-only, nothing external
   is being acted on. Respond directly once research is done.
6. Optionally offer to save the brief to notes table if the user says so.

**Why this needs planning but not confirmation:** multiple searches need
sequencing and synthesis, but nothing irreversible happens, so no gate is needed.

---

## Scenario 4: "Every Monday, check which invoices are due that week and message me a summary"

**Task type:** Cron registration + recurring query template, no immediate execution

1. Parse recurrence ("every Monday") into cron expression.
2. Define the query template (due within 7 days) to run at execution time, not
   now — the data must be fresh each run, not cached from setup time.
3. **Checkpoint** — confirm cron schedule and delivery channel (chat message?
   email? both?) before registering.
4. Register job in cron table, linked to a saved tool-call definition.
5. Confirm registration back to user with next run time.
6. (No further action until the actual scheduled trigger fires — this is a
   setup task, not a task that runs long.)

**Why this needs planning:** this is task *definition*, not task *execution* —
the plan is stored, not run, so the system must distinguish "set this up" from
"do this now."

---

## Scenario 5: "Read this contract PDF and tell me if anything looks off compared to our usual terms"

**Task type:** Document extraction + comparison against stored reference + judgment

1. Extract text from uploaded PDF.
2. Retrieve "usual terms" reference doc/notes from memory (vector + FTS hybrid
   — exact clause matches need FTS, conceptual similarity needs vectors).
3. Compare clause-by-clause where feasible; flag deviations.
4. **No confirmation checkpoint** — this is advisory output, not an action.
   Respond directly with findings.
5. Offer, don't assume: "Want me to save these deviations as a note for next
   time?" — only writes to memory on explicit yes.

**Why this needs planning:** two documents must be reconciled against each
other, which is a comparison task, not a lookup.

---

## Scenario 6: Preference learning — general pattern (applies across scenarios)

**Task type:** Passive pattern tracking, not a user-triggered task itself

1. Every completed task logs: task_type, entities involved, choices made
   (theme used, tone used, channel used).
2. When the same choice repeats N times (threshold, e.g. 3) for the same
   context (same client, same task type), mark it as a "learned default."
3. Learned defaults change future behavior from "ask" to "state and allow
   override": *"Sending with your usual theme — say stop if you want to
   change it"* rather than a hard question.
4. **Financial/external-send actions never fully skip confirmation**, even
   with a learned default — they downgrade from an open question to a
   statement-with-veto-window. This is a deliberate exception: convenience
   should never fully remove the checkpoint on irreversible actions.
5. Preferences are stored per-entity (per-client, per-task-type), not globally,
   so "usual theme for Nabil" doesn't leak into "usual theme for everyone."

---

## Scenario 7: "Where are we on the Naaz Book Depot project — give me a status"

**Task type:** Multi-table aggregation, read-only, no external tools

1. Query tasks table filtered by client/project tag.
2. Query cron/tool_calls log for recent related activity (last invoice sent,
   last email, last research done for this client).
3. Aggregate into a status summary.
4. **No checkpoint** — pure read, respond directly.

**Why this needs planning:** several tables must be joined conceptually even
though no single SQL join necessarily covers it (tasks + tool_calls + notes).

---

## Responsiveness rule (applies to all scenarios above)

For any scenario with **3+ steps or any external/irreversible action**, FRIDAY
must:
- Immediately acknowledge the task and show a checklist (not a silent think),
  e.g.: *"On it — checking client record, dues, and brand theme. I'll confirm
  before sending."*
- Never block the chat interface waiting on the full plan to complete. The
  task gets a task_id; the user can ask "where are we on that invoice task?"
  at any point and get current checklist state instead of waiting on the
  original stream.
- If the task will take a while (e.g. multi-source web research), say so
  upfront with an estimate, not silence.

**Fast-path exception:** single-source, read-only lookups (e.g. "what's
Nabil's email?") skip planning entirely and answer directly — planning
overhead should only trigger when the query genuinely spans multiple sources
or ends in an external action.
