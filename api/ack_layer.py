import time
import re
import logging
from typing import List, Optional

logger = logging.getLogger(__name__)

# Tiered Phrase Pools
PHRASE_POOLS = {
    "making_plan": [
        "Okay, making the plan for you now...",
        "Understood, drafting the plan right away...",
        "Got it, setting up the execution plan...",
        "Sure, building out the steps for this...",
        "On it, mapping out the plan now..."
    ],
    "extracting_info": [
        "Got it, extracting the information now...",
        "Pulling those details together for you...",
        "Searching our records to extract what you need...",
        "Gathering and extracting the data now...",
        "Looking into this and extracting the relevant details..."
    ],
    "problem_solving": [
        "On it, analyzing this complex task...",
        "Understood, working through the solution...",
        "Analyzing the problem and setting up the pipeline...",
        "Got it, processing this complex workflow...",
        "Breaking down the problem and getting to work..."
    ],
    "scheduling": [
        "Sure, setting up the schedule...",
        "Got it, configuring the task schedule...",
        "On it, scheduling this right now...",
        "Setting the reminder and schedule for you..."
    ],
    "web_search": [
        "Looking that up on the web...",
        "Checking the internet for you...",
        "Searching the web right now...",
        "Let me find that online...",
        "Pulling up web results..."
    ],
    "db_lookup": [
        "Checking the database...",
        "Looking into our records...",
        "Pulling from the database...",
        "Retrieving that data now...",
        "Querying the records..."
    ],
    "calculation": [
        "Crunching the numbers...",
        "Running the calculations...",
        "Let me calculate that...",
        "Doing the math...",
        "Calculating now..."
    ],
    "generic_fast": [
        "Okay, doing that now.",
        "On it.",
        "One sec.",
        "Working on it.",
        "Right away."
    ],
    "generic_medium": [
        "Hold on, gathering the details.",
        "Let me pull that together.",
        "Checking a couple of things.",
        "Working on gathering those records.",
        "Just a minute while I check."
    ],
    "long": [
        "This'll take a bit — I'll let you know when it's done.",
        "Digging into this properly, give me a moment and I'll follow up.",
        "Analyzing this across multiple sources — back in a moment.",
        "This might take a minute, I'll be right back.",
        "Working on this extensive task, hold tight."
    ],
    "long_followup": [
        "Still working on this — almost there.",
        "Still processing the details — just finishing up.",
        "Almost done with this, just a moment more.",
        "Wrapping this up now.",
        "Hold tight, nearly finished."
    ],
}

# In-memory session rotation tracking
_history: List[str] = []
MAX_HISTORY = 5


def reset_history() -> None:
    """Reset phrase history (useful for isolated tests)."""
    global _history
    _history.clear()


def get_history() -> List[str]:
    """Return a copy of the current session rotation history."""
    return list(_history)


def extract_entity_name(prompt: str) -> Optional[str]:
    """
    Extracts entity name (e.g. 'Nabil') if present in prompt.
    Executes in microsecond time without external calls.
    """
    if not prompt:
        return None

    p_lower = prompt.lower()
    if "nabil" in p_lower:
        return "Nabil"

    match = re.search(r"\b(?:for|client|account|dues for|reminders for|invoice to)\s+([A-Z][a-z]+)\b", prompt, re.IGNORECASE)
    if match:
        name = match.group(1)
        if name.lower() not in ("all", "my", "the", "any", "anyone", "me", "you"):
            return name.capitalize()

    match_possessive = re.search(r"\b([A-Z][a-z]+)'s\b", prompt)
    if match_possessive:
        return match_possessive.group(1).capitalize()

    return None


def estimate_duration_tier(
    steps: Optional[list] = None,
    has_web_search: bool = False,
    is_bulk: bool = False,
    prompt: str = ""
) -> str:
    """
    Function estimate_duration_tier(steps: list, has_web_search: bool = False, is_bulk: bool = False, prompt: str = "") -> str:
    - Returns "long" if has_web_search or is_bulk or len(steps) >= 4.
    - Returns "medium" if len(steps) >= 2.
    - Returns "fast" otherwise.
    """
    step_count = len(steps) if steps is not None else 0

    if prompt:
        p_lower = prompt.lower()
        if "loan" in p_lower or "web_search" in p_lower or "search" in p_lower or "google" in p_lower or "online" in p_lower:
            has_web_search = True
        if "bulk" in p_lower or "all clients" in p_lower or "all my clients" in p_lower:
            is_bulk = True

    if has_web_search or is_bulk or step_count >= 4:
        return "long"
    elif step_count >= 2:
        return "medium"
    else:
        return "fast"


def detect_ack_scenario(prompt: str) -> Optional[str]:
    """Detects task-specific scenario from prompt text to select natural, intent-aware acknowledgment phrases."""
    if not prompt:
        return None
    p_lower = prompt.lower()
    if any(w in p_lower for w in ["plan", "roadmap", "strategy", "checklist", "steps", "outline", "draft a plan"]):
        return "making_plan"
    if any(w in p_lower for w in ["extract", "pull", "retrieve", "find details", "summarize data", "get information"]):
        return "extracting_info"
    if any(w in p_lower for w in ["schedule", "remind", "reminder", "cron", "set timer"]):
        return "scheduling"
    if any(w in p_lower for w in ["solve", "debug", "complex", "calculate", "analyze", "pipeline", "workflow"]):
        return "problem_solving"
    return None


def select_ack(tier: str, entity_name: Optional[str] = None, scenario: str = None, prompt: str = "") -> str:
    """
    Selects an acknowledgment phrase.
    - If entity_name is resolved instantly without delay, prefers custom template (e.g. "Checking {entity_name}'s account now") if not recently used.
    - Autodetects task scenario (making_plan, extracting_info, problem_solving, scheduling) if scenario is not explicitly supplied.
    - Selects next non-repeated phrase from tier pool.
    - Ensures NO phrase repeats back-to-back in session history.
    - Speed < 0.01 ms.
    """
    t0 = time.perf_counter()
    global _history

    if not scenario and prompt:
        scenario = detect_ack_scenario(prompt)

    last_phrase = _history[-1] if _history else None
    selected_phrase = None

    if entity_name:
        custom_candidate = f"Checking {entity_name}'s account now"
        if custom_candidate != last_phrase and custom_candidate not in _history:
            selected_phrase = custom_candidate

    if not selected_phrase:
        mapped_tier = "generic_fast" if tier == "fast" else ("generic_medium" if tier == "medium" else tier)
        
        if scenario and scenario in PHRASE_POOLS:
            pool = PHRASE_POOLS[scenario]
        else:
            pool = PHRASE_POOLS.get(mapped_tier, PHRASE_POOLS.get("generic_fast", ["Give me a moment."]))

        # 1. Candidate that is NOT last_phrase and NOT in history
        candidates = [p for p in pool if p != last_phrase and p not in _history]
        if candidates:
            selected_phrase = candidates[0]
        else:
            # 2. Candidate that is NOT last_phrase (prevents back-to-back repeat)
            candidates = [p for p in pool if p != last_phrase]
            if candidates:
                selected_phrase = candidates[0]
            else:
                selected_phrase = pool[0]

    _history.append(selected_phrase)
    if len(_history) > MAX_HISTORY:
        _history.pop(0)

    elapsed_ms = (time.perf_counter() - t0) * 1000
    logger.debug(f"[AckLayer] Selected tier='{tier}', scenario='{scenario}', entity='{entity_name}' -> '{selected_phrase}' in {elapsed_ms:.4f}ms")
    return selected_phrase


def select_long_followup() -> str:
    """Select next non-repeated phrase from long_followup pool."""
    return select_ack("long_followup")
