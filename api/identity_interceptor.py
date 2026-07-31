import re
import logging
from typing import Tuple
from identity_manager import entity_state, set_user_name, set_preferred_title

logger = logging.getLogger(__name__)

# Flexible Microsecond Regex Patterns (< 15 microseconds execution time)
USER_NAME_QUERY_RE = re.compile(
    r'\b(what(?:\'s|\s+is)\s+my\s+name|who\s+am\s+i|do\s+you\s+know\s+my\s+name|what\s+do\s+you\s+call\s+me|remember\s+my\s+name)\b',
    re.IGNORECASE
)

SELF_NAME_QUERY_RE = re.compile(
    r'\b(what(?:\'s|\s+is)\s+your\s+name|who\s+are\s+you|what\s+is\s+this\s+ai|tell\s+me\s+your\s+name)\b',
    re.IGNORECASE
)

# Compound Name & Title ("Yes my name is Arif but address me as Sir")
COMPOUND_NAME_TITLE_RE = re.compile(
    r'my\s+name\s+is\s+([a-zA-Z]{2,20}).*?(?:address\s+me\s+as|call\s+me|refer\s+to\s+me\s+as)\s+([a-zA-Z]{2,20})\b',
    re.IGNORECASE
)

# Title Only ("Address me as Sir", "Call me Sir")
TITLE_ONLY_RE = re.compile(
    r'\b(?:address\s+me\s+as|call\s+me|refer\s+to\s+me\s+as)\s+([a-zA-Z]{2,20})\b',
    re.IGNORECASE
)

# Simple Name Set ("My name is Arif")
SIMPLE_NAME_SET_RE = re.compile(
    r'\b(?:my\s+name\s+is|i\s+am)\s+([a-zA-Z]{2,20})\b',
    re.IGNORECASE
)

# Safety blacklist of adjectives & states to prevent false positive name updates ("I am happy", "I am working")
NON_NAME_WORDS = frozenset([
    "a", "the", "friday", "user", "human", "happy", "ready", "busy", "home",
    "sorry", "late", "tired", "here", "going", "back", "working", "fine", "good",
    "bad", "okay", "ok", "sure", "done", "lost", "trying", "thinking", "feeling",
    "looking", "just", "also", "still", "not", "so", "very", "really", "always",
    "never", "new", "old", "here", "there", "alone", "afraid", "excited", "bored"
])


def intercept_identity_query(prompt_text: str) -> Tuple[bool, str]:
    """
    Microsecond O(1) Deterministic Identity & Honorific Interceptor (< 0.05 ms / 50 microseconds).
    Directly resolves identity, title, & self-awareness questions without hitting LLM inference.
    """
    clean_text = prompt_text.strip()
    if not clean_text or len(clean_text) > 150:
        return False, ""

    title_str = entity_state.preferred_title or "Sir"

    # 1. Compound Name & Title ("My name is Arif but address me as Sir")
    match_compound = COMPOUND_NAME_TITLE_RE.search(clean_text)
    if match_compound:
        name_val = match_compound.group(1).capitalize()
        title_val = match_compound.group(2).capitalize()
        
        if name_val.lower() not in NON_NAME_WORDS:
            set_user_name(name_val)
        if title_val.lower() not in NON_NAME_WORDS:
            set_preferred_title(title_val)
            title_str = entity_state.preferred_title

        resp = f"Understood, {title_str}. I've saved your name as {entity_state.user_name} and will address you as {title_str}."
        logger.info(f"[Identity Interceptor] Intercepted Compound Identity -> Name: '{entity_state.user_name}', Title: '{title_str}'")
        return True, resp

    # 2. Title Only ("Address me as Sir", "Call me Sir")
    match_title = TITLE_ONLY_RE.search(clean_text)
    if match_title:
        title_val = match_title.group(1).capitalize()
        if title_val.lower() not in NON_NAME_WORDS:
            set_preferred_title(title_val)
            title_str = entity_state.preferred_title
        resp = f"Understood, {title_str}. I will address you as {title_str} from now on."
        logger.info(f"[Identity Interceptor] Intercepted Title Only -> Title: '{title_str}'")
        return True, resp

    # 3. Simple Name Set ("My name is Arif")
    match_name = SIMPLE_NAME_SET_RE.search(clean_text)
    if match_name:
        name = match_name.group(1).capitalize()
        if name.lower() not in NON_NAME_WORDS:
            set_user_name(name)
            resp = f"Got it, {title_str}! I've saved your name as {name}."
            logger.info(f"[Identity Interceptor] Intercepted Name Set -> '{name}'")
            return True, resp

    # 4. User Name Query Pattern ("What is my name?", "Who am I?")
    if USER_NAME_QUERY_RE.search(clean_text):
        if entity_state.user_name:
            resp = f"Your name is {entity_state.user_name}, {title_str}."
            logger.info(f"[Identity Interceptor] User Name Query -> Known: '{entity_state.user_name}'")
            return True, resp
        else:
            resp = f"I don't have a record of your name yet, {title_str}. Tell me what your name is and I'll remember it!"
            logger.info("[Identity Interceptor] User Name Query -> Unknown (Returned Grounded Negative)")
            return True, resp

    # 5. Self Name Query Pattern ("What is your name?", "Who are you?")
    if SELF_NAME_QUERY_RE.search(clean_text):
        resp = f"I am {entity_state.self_name}, your AI assistant and technical collaborator, {title_str}."
        logger.info("[Identity Interceptor] Self Name Query -> Returned Self Identity")
        return True, resp

    return False, ""
