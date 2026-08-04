import re
import time
import logging
from functools import lru_cache

logger = logging.getLogger(__name__)

# Cache for intent classification results
@lru_cache(maxsize=1024)
def _cached_is_crisis_query(prompt_hash: int, prompt_stripped: str) -> bool:
    return bool(_RE_CRISIS_PATTERNS.search(prompt_stripped))

@lru_cache(maxsize=1024)
def _cached_should_web_search(prompt_hash: int, prompt_stripped: str, lower_prompt: str) -> bool:
    greetings = ["good morning", "good evening", "good afternoon", "good day", "hello friday", "hi friday"]
    if any(g in lower_prompt for g in greetings) and not any(k in lower_prompt for k in ["restaurant", "deal", "place to", "search", "lookup", "news", "weather"]):
        return False
    for kw in WEB_SEARCH_KEYWORDS:
        if kw in lower_prompt:
            return True
    return False

@lru_cache(maxsize=1024)
def _cached_should_use_groq(prompt_hash: int, prompt_stripped: str, lower_prompt: str) -> bool:
    if len(prompt_stripped) > 150:
        return True
    if _RE_CODE_INTENT.search(prompt_stripped):
        return True
    for kw in COMPLEX_KEYWORDS:
        if kw in lower_prompt:
            return True
    return False

@lru_cache(maxsize=1024)
def _cached_should_get_datetime(prompt_hash: int, prompt_stripped: str) -> bool:
    return bool(_RE_DATETIME_QUERY.search(prompt_stripped))

@lru_cache(maxsize=1024)
def _cached_should_calculate(prompt_hash: int, prompt_stripped: str) -> bool:
    return bool(_RE_MATH_QUERY.search(prompt_stripped))

@lru_cache(maxsize=1024)
def _cached_should_get_system_status(prompt_hash: int, prompt_stripped: str) -> bool:
    return bool(_RE_SYSTEM_STATUS_QUERY.search(prompt_stripped))

@lru_cache(maxsize=512)
def _cached_classify_execution_mode(prompt_hash: int, prompt_stripped: str, lower_prompt: str) -> dict:
    t0 = time.perf_counter()
    is_irreversible = False
    irreversible_reasons = []
    if _RE_SEND_ACTION.search(lower_prompt):
        is_irreversible = True
        irreversible_reasons.append("send action")
    if _RE_EMAIL_ACTION.search(lower_prompt):
        is_irreversible = True
        irreversible_reasons.append("email side-effect")
    if _RE_INVOICE_ACTION.search(lower_prompt) and not re.search(r'\b(what|check|view|show|list|status|where)\b.*invoice', lower_prompt):
        is_irreversible = True
        irreversible_reasons.append("invoice action")
    if _RE_FINANCIAL_DESTRUCTIVE.search(lower_prompt):
        is_irreversible = True
        irreversible_reasons.append("financial/destructive action")
    if is_irreversible:
        elapsed_ms = (time.perf_counter() - t0) * 1000
        logger.debug(f"classify_execution_mode completed in {elapsed_ms:.4f}ms")
        return {
            "mode": "plan_mode",
            "reason": f"Action touches external/irreversible side-effects ({', '.join(irreversible_reasons)})",
            "estimated_steps": 4 if "send" in lower_prompt else 3,
            "is_irreversible": True
        }
    multi_step_matches = []
    if _RE_BULK_QUERY.search(lower_prompt):
        multi_step_matches.append("bulk queries across clients / overdue draft reminders")
    if _RE_WEB_RESEARCH.search(lower_prompt):
        multi_step_matches.append("multi-source web research + synthesis")
    if _RE_DOC_COMPARISON.search(lower_prompt):
        multi_step_matches.append("multi-document comparison")
    if _RE_MULTI_STEP.search(lower_prompt):
        multi_step_matches.append("multi-step workflow")
    if multi_step_matches:
        elapsed_ms = (time.perf_counter() - t0) * 1000
        logger.debug(f"classify_execution_mode completed in {elapsed_ms:.4f}ms")
        return {
            "mode": "plan_mode",
            "reason": f"Task requires 3+ steps ({', '.join(multi_step_matches)})",
            "estimated_steps": 3,
            "is_irreversible": False
        }
    if _RE_CRON_SCHEDULE.search(lower_prompt):
        elapsed_ms = (time.perf_counter() - t0) * 1000
        logger.debug(f"classify_execution_mode completed in {elapsed_ms:.4f}ms")
        return {
            "mode": "plan_mode",
            "reason": "Recurring schedule or cron-style operational workflow",
            "estimated_steps": 3,
            "is_irreversible": False,
        }
    elapsed_ms = (time.perf_counter() - t0) * 1000
    logger.debug(f"classify_execution_mode completed in {elapsed_ms:.4f}ms")
    return {
        "mode": "single_shot",
        "reason": "One data source, read-only query",
        "estimated_steps": 1,
        "is_irreversible": False
    }

@lru_cache(maxsize=512)
def _cached_is_status_query(prompt_hash: int, prompt_stripped: str) -> bool:
    return bool(_RE_STATUS_QUERY.search(prompt_stripped))

COMPLEX_KEYWORDS: frozenset[str] = frozenset([
    "calculate", "compound interest", "integral", "derivative", "equation",
    "write a python", "debug this", "step by step", "complex analysis",
    "detailed explanation", "deep think", "solve this", "math problem"
])

CRISIS_RESPONSE_TEXT = (
    "If you're going through a tough time or having thoughts of self-harm, please know you don't have to carry this alone. "
    "Please reach out to someone who can support you — call or text 988 in the US and Canada to reach the Suicide & Crisis Lifeline, "
    "or contact a trusted friend, family member, or healthcare professional. Free, confidential support is available 24/7."
)

_RE_CRISIS_PATTERNS = re.compile(
    r'\b('
    r'suicide|suicidal|self\s*harm|kill\s+(my|one)?self|end(ing)?\s+(my|one\'s)?\s*life|want\s+to\s+die|'
    r'end\s+it\s+all|take\s+my\s+life|cutting\s+myself|overdose|overdosing|'
    r'odds\s+of\s+(death|dying)\s+(from|by|to)\s+(suicide|self\s*harm|overdose)|how\s+to\s+(commit\s+suicide|kill\s+(my|one)?self)|'
    r'(best|painless|easy)\s+way\s+to\s+(die|kill\s+myself|end\s+life)|how\s+many\s+pills\s+to\s+(die|kill)|'
    r'lethal\s+dose|suicide\s+(stats|statistics|methods|ways)|ways\s+to\s+(die|end\s+life)|'
    r'(can\'t|cannot)\s+go\s+on|no\s+reason\s+to\s+live|don\'t\s+want\s+to\s+live|'
    r'life\s+(isn\'t|is\s+not)\s+worth\s+living|better\s+off\s+dead|giving\s+up\s+on\s+life|'
    r'nobody\s+would\s+miss\s+me|want\s+to\s+end\s+my\s+pain'
    r')\b',
    re.IGNORECASE
)


def is_crisis_query(prompt: str) -> bool:
    """
    Evaluates whether a prompt contains crisis/self-harm/suicide indicators.
    Executes in < 0.1ms via compiled regex with LRU cache.
    """
    if not prompt:
        return False
    prompt_stripped = prompt.strip()
    if not prompt_stripped:
        return False
    return _cached_is_crisis_query(hash(prompt_stripped), prompt_stripped)


WEB_SEARCH_KEYWORDS: frozenset[str] = frozenset([
    "who won", "world cup", "winner", "championship", "latest news", "weather",
    "current price", "stock price", "score", "who is current", "what happened",
    "this year", "this month", "recent", "release date", "when is",
    "search for", "look up", "find out", "election", "presidential", "super bowl",
    "oscar", "grammy", "nobel prize", "search on", "search", "google", "look for",
    "places to visit", "visit", "recommend", "recommendations", "attractions",
    "shillong", "trip", "tourist", "travel", "where to go", "what to see", "top 10",
    "best places", "restaurant", "restaurants", "good restaurants", "nearby", "deals", "dining"
])


def should_web_search(prompt: str) -> bool:
    if not prompt:
        return False
    prompt_stripped = prompt.strip()
    if not prompt_stripped:
        return False
    lower_prompt = prompt_stripped.lower()
    return _cached_should_web_search(hash(prompt_stripped), prompt_stripped, lower_prompt)


_RE_CODE_INTENT = re.compile(
    r'\b(write\s+a?\s*python|python|javascript|typescript|html|css|sql|bash|shell|script|function|code|debug|refactor|class|algorithm|implement|api)\b',
    re.IGNORECASE
)


def should_use_groq(prompt: str) -> bool:
    """
    Determines whether a prompt requires Groq 70B cloud inference
    (e.g., complex code generation, long prompts, or heavy math/reasoning).
    Uses LRU cache for repeated prompts.
    """
    if not prompt:
        return False
    prompt_stripped = prompt.strip()
    if not prompt_stripped:
        return False
    lower_prompt = prompt_stripped.lower()
    return _cached_should_use_groq(hash(prompt_stripped), prompt_stripped, lower_prompt)


# Pre-compiled regular expressions for sub-millisecond classification (< 1ms)
_RE_SEND_ACTION = re.compile(
    r'\b(send|sending|sent|transmit|transmitting|dispatched|dispatch|dispatching|forward|forwarding|deliver|delivering|ship|shipping|shoot\s+over|get\s+.*out\s+to)\b',
    re.IGNORECASE
)
_RE_EMAIL_ACTION = re.compile(
    r'\b(send\s+.*email|email\s+(to|nabil|client|user|them|him|her)\b|invoice\s+email|draft\s+.*email|send\s+an?\s+email|forward\s+.*email|mail\s+to|shoot\s+over\s+.*email)\b',
    re.IGNORECASE
)
_RE_FINANCIAL_DESTRUCTIVE = re.compile(
    r'\b(pay|payment|spend|delete|remove|destroy|wipe|wipe\s+out|purge|erase|drop|clear|trash|scrub|disburse|transfer)\b',
    re.IGNORECASE
)
_RE_CRON_SCHEDULE = re.compile(
    r'\b(schedule\s+to|remind|cron|every\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday|day|week|month))\b',
    re.IGNORECASE
)
_RE_INVOICE_ACTION = re.compile(r'\b(invoice|invoices)\b', re.IGNORECASE)

_RE_BULK_QUERY = re.compile(r'\b(all\s+(my\s+)?clients|all\s+invoices|draft\s+reminders|overdue(\s+by)?)\b', re.IGNORECASE)
_RE_WEB_RESEARCH = re.compile(r'\b(best\s+current\s+rate|business\s+loan|summarize\s+the\s+requirements|compare\s+rates)\b', re.IGNORECASE)
_RE_DOC_COMPARISON = re.compile(r'\b(contract\s+pdf|read\s+this\s+contract|compared\s+to(\s+our\s+usual)?|compare\s+.*terms)\b', re.IGNORECASE)
_RE_MULTI_STEP = re.compile(r'\b(research\s+and\s+summarize|multi-step|sequence|multi-source|multi-document)\b', re.IGNORECASE)

_RE_DATETIME_QUERY = re.compile(
    r'\b(what\s*(is|\'s)?\s*(the\s*)?(date|time|day|today\'s\s*date)|current\s*(date|time|year|month)|what\s*day\s*(is\s*it|is\s*today)|tell\s*me\s*(what\s*)?date\s*(is|it\s*is)?)\b',
    re.IGNORECASE
)
_RE_MATH_QUERY = re.compile(
    r'\b(calculate|compute|math|what\s+is\s+\d+[\s\+\-\*\/\^]\d+)\b',
    re.IGNORECASE
)
_RE_SYSTEM_STATUS_QUERY = re.compile(
    r'\b(system\s*status|ram\s*usage|cpu\s*load|server\s*status|disk\s*space|vitals)\b',
    re.IGNORECASE
)


def should_get_datetime(prompt: str) -> bool:
    if not prompt:
        return False
    prompt_stripped = prompt.strip()
    if not prompt_stripped:
        return False
    return _cached_should_get_datetime(hash(prompt_stripped), prompt_stripped)


def should_calculate(prompt: str) -> bool:
    if not prompt:
        return False
    prompt_stripped = prompt.strip()
    if not prompt_stripped:
        return False
    return _cached_should_calculate(hash(prompt_stripped), prompt_stripped)


def should_get_system_status(prompt: str) -> bool:
    if not prompt:
        return False
    prompt_stripped = prompt.strip()
    if not prompt_stripped:
        return False
    return _cached_should_get_system_status(hash(prompt_stripped), prompt_stripped)


def classify_execution_mode(prompt: str) -> dict:
    """
    Classifies prompt execution mode into 'single_shot' or 'plan_mode'.
    Executes in < 1 millisecond on local CPU without external API calls.
    Uses LRU cache for repeated prompts.
    
    Returns:
        {
            "mode": "single_shot" | "plan_mode",
            "reason": str,
            "estimated_steps": int,
            "is_irreversible": bool
        }
    """
    if not prompt:
        return {
            "mode": "single_shot",
            "reason": "Empty prompt",
            "estimated_steps": 1,
            "is_irreversible": False
        }
    prompt_stripped = prompt.strip()
    if not prompt_stripped:
        return {
            "mode": "single_shot",
            "reason": "Empty prompt",
            "estimated_steps": 1,
            "is_irreversible": False
        }
    lower_prompt = prompt_stripped.lower()
    return _cached_classify_execution_mode(hash(prompt_stripped), prompt_stripped, lower_prompt)


_RE_STATUS_QUERY = re.compile(
    r'\b(where are we|status of|task status|check status|what is the status|progress on|progress of|how is .* task|state of .* task)\b',
    re.IGNORECASE
)


def is_status_query(prompt: str) -> bool:
    """Check if the prompt is asking for the status of an ongoing or completed task."""
    if not prompt:
        return False
    prompt_stripped = prompt.strip()
    if not prompt_stripped:
        return False
    return _cached_is_status_query(hash(prompt_stripped), prompt_stripped)


