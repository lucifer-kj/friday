import logging
from datetime import datetime, UTC

logger = logging.getLogger(__name__)

GREETING_CACHE: dict[str, str] = {
    "hello": "Hello sir. How may I assist you today?",
    "hello friday": "Hello boss. Systems are online and at your service.",
    "hi friday": "Hello sir. How can I help?",
    "hi": "Hello sir. At your service.",
    "good morning": "Good morning sir. All systems are operational.",
    "good morning friday": "Good morning sir. All systems are operational.",
    "good evening": "Good evening boss. Ready when you are.",
    "good evening friday": "Good evening boss. Ready when you are.",
    "good afternoon": "Good afternoon boss. All systems nominal.",
    "good afternoon friday": "Good afternoon boss. All systems nominal.",
    "who are you": "I am Friday, your AI assistant and technical collaborator.",
    "status report": "All systems are operating normally, sir. RAM usage is at thirty two percent.",
    "thank you": "You're very welcome, sir.",
    "thanks friday": "Always a pleasure, boss."
}

def check_greeting_cache(user_input: str) -> tuple[bool, str]:
    clean_in = user_input.lower().strip(" \t\n\r!?.")
    if not clean_in:
        return False, ""
    
    response = GREETING_CACHE.get(clean_in)
    if response is None and clean_in.endswith(" friday"):
        base_clean = clean_in[:-7].strip()
        response = GREETING_CACHE.get(base_clean)
        
    if response is None:
        return False, ""
    
    # Time awareness
    hour = datetime.now(UTC).hour
    if "Good morning" in response and hour >= 12:
        if hour >= 17:
            response = response.replace("Good morning", "Good evening")
        else:
            response = response.replace("Good morning", "Good afternoon")
    elif "Good evening" in response and hour < 17:
        if hour < 12:
            response = response.replace("Good evening", "Good morning")
        else:
            response = response.replace("Good evening", "Good afternoon")
            
    return True, response
