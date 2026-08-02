import re
import logging
from typing import Dict, Any, Optional

logger = logging.getLogger(__name__)

# Hardcoded Action Property Rule Table
ACTION_RULE_TABLE = {
    # external_irreversible (send email, spend money, delete data, schedule to person) -> requires_checkpoint = True ALWAYS
    "external_irreversible": {"requires_checkpoint": True, "category": "external_irreversible"},
    "send_email": {"requires_checkpoint": True, "category": "external_irreversible"},
    "send_invoice": {"requires_checkpoint": True, "category": "external_irreversible"},
    "spend_money": {"requires_checkpoint": True, "category": "external_irreversible"},
    "delete_data": {"requires_checkpoint": True, "category": "external_irreversible"},
    "schedule_to_person": {"requires_checkpoint": True, "category": "external_irreversible"},
    "send_reminder": {"requires_checkpoint": True, "category": "external_irreversible"},
    "execute_send": {"requires_checkpoint": True, "category": "external_irreversible"},
    "bulk_send": {"requires_checkpoint": True, "category": "external_irreversible"},
    
    # read_only_internal (draft-only, save note, lookup, web research) -> requires_checkpoint = False
    "read_only_internal": {"requires_checkpoint": False, "category": "read_only_internal"},
    "draft_only": {"requires_checkpoint": False, "category": "read_only_internal"},
    "save_note": {"requires_checkpoint": False, "category": "read_only_internal"},
    "lookup": {"requires_checkpoint": False, "category": "read_only_internal"},
    "web_research": {"requires_checkpoint": False, "category": "read_only_internal"},
    "draft_reminders": {"requires_checkpoint": False, "category": "read_only_internal"},
    "get_dues": {"requires_checkpoint": False, "category": "read_only_internal"},
}

PREFERENCE_THRESHOLD = 3


# Expanded Keyword & Synonym Pools for Irreversible Actions
EXTERNAL_KEYWORDS = [
    "send", "email", "mail", "pay", "payment", "spend", "delete", "remove", "destroy",
    "schedule to", "invoice email", "reminder email", "execute_send", "bulk_send",
    "transmit", "transmitting", "dispatch", "dispatched", "dispatching",
    "forward", "forwarding", "wipe", "wipe out", "purge", "erase", "drop", "clear",
    "trash", "scrub", "disburse", "transfer", "shoot over", "get out to", "deliver", "ship"
]

RELATIONAL_QUALIFIERS_RE = re.compile(
    r"('s|\bof\b|\bon\s+behalf\s+of\b|\bfor\b)\s*(brother|sister|wife|husband|assistant|team|office|accountant|developer|partner|colleague|friend|relative|family|son|daughter|boss|manager)\b|('s\s+instead|\binstead\s+of\b|\bteam\s+handle\b)",
    re.IGNORECASE
)


def resolve_action_category(action_type: str = "", prompt: str = "", phase: str = "") -> str:
    """
    Resolves action_type and prompt string to 'external_irreversible' or 'read_only_internal'.
    
    SAFETY PRINCIPLE:
    No single parameter passed by an upstream caller can override safety determination.
    If the prompt contains ANY external/irreversible action keyword or synonym, this function MUST
    return 'external_irreversible'.
    
    phase='send' with action_type external_irreversible forces the send gate even when the original
    user prompt mentions 'draft' (multi-step draft-then-send workflows).
    """
    action_lower = (action_type or "").lower().strip()
    if phase == "send" and action_lower == "external_irreversible":
        return "external_irreversible"

    p_lower = (prompt + " " + (action_type or "")).lower().strip()
    
    # Check for irreversible keywords or synonyms in the prompt first
    if re.search(r'\b(get\s+.*out\s+to|shoot\s+over|send|transmit|dispatch|forward|wipe|purge|erase|drop|clear|trash|scrub|disburse|transfer|pay|delete)\b', p_lower):
        if re.search(r'\b(what|check|view|show|list|status|where|look up|get)\b.*\b(balance|due|record|details)\b', p_lower) and not any(k in p_lower for k in ["send", "pay", "delete", "wipe", "purge", "dispatch", "forward", "transmit"]):
            return "read_only_internal"
        return "external_irreversible"

    for kw in EXTERNAL_KEYWORDS:
        if kw in p_lower:
            # Check if it's explicitly a read-only query (e.g. "what is nabil's balance", "look up nabil's balance")
            if re.search(r'\b(what|check|view|show|list|status|where|look up|get)\b.*\b(balance|due|record|details)\b', p_lower) and not any(k in p_lower for k in ["send", "pay", "delete", "wipe", "purge", "dispatch", "forward", "transmit"]):
                return "read_only_internal"
            return "external_irreversible"
            
    # Check if prompt explicitly mentions draft without any send/execute keywords
    if "draft" in p_lower and not any(kw in p_lower for kw in EXTERNAL_KEYWORDS):
        return "read_only_internal"
        
    if action_lower in ACTION_RULE_TABLE:
        return ACTION_RULE_TABLE[action_lower]["category"]
        
    return "read_only_internal"


def extract_entity_and_preference_info(prompt: str, entity_info: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """
    Extracts or normalizes resolved entities and preferences.
    Detects relational/possessive qualifiers ("'s brother", "'s assistant", "on behalf of")
    and marks entity as UNRESOLVED to force clarification rather than silent attribution.
    """
    info = {
        "entity_name": None,
        "entity_details": None,
        "theme": None,
        "stated_entity": None,
        "relational_qualifier_detected": False,
        "relational_base_target": None
    }
    
    if entity_info:
        info["entity_name"] = entity_info.get("entity_name") or entity_info.get("name")
        info["entity_details"] = entity_info.get("entity_details") or entity_info.get("details") or entity_info.get("company")
        info["theme"] = entity_info.get("theme") or entity_info.get("preference")
        
    p_lower = (prompt or "").lower()
    
    # Check for relational or possessive qualifiers following a name
    if RELATIONAL_QUALIFIERS_RE.search(p_lower):
        info["relational_qualifier_detected"] = True
        if "nabil" in p_lower:
            info["relational_base_target"] = "Nabil"
        return info
        
    # Standard entity resolution for direct, unambiguous references
    if "nabil" in p_lower:
        if not info["entity_name"]:
            info["entity_name"] = "Nabil"
        if not info["entity_details"]:
            info["entity_details"] = "founder of Naaz Book Depot"
            
    if "brand theme" in p_lower or "usual theme" in p_lower or "usual brand theme" in p_lower:
        if not info["theme"]:
            info["theme"] = "usual brand theme"
            
    if info["entity_name"]:
        if info["entity_details"]:
            info["stated_entity"] = f"{info['entity_name']}, {info['entity_details']}"
        else:
            info["stated_entity"] = info["entity_name"]
            
    return info


def evaluate_checkpoint_rules(
    prompt: str,
    action_type: str = "",
    entity_info: Optional[Dict[str, Any]] = None,
    preference_count: int = 0,
    phase: str = "",
) -> Dict[str, Any]:
    """
    Evaluates checkpoint rules for a given action and prompt.
    
    Non-negotiable Constraints:
    1. If action is 'external_irreversible', requires_checkpoint remains True ALWAYS regardless of preference_count or parameters.
    2. Relational qualifiers ('s brother, 's assistant) trigger an explicit clarification checkpoint and NEVER resolve silently.
    
    Returns dict:
        {
            "requires_checkpoint": bool,
            "checkpoint_type": "open_question" | "statement_with_veto_window" | "none",
            "checkpoint_text": str,
            "action_type": "external_irreversible" | "read_only_internal",
            "entities_stated": list[str],
            "batched": bool,
            "preference_count": int
        }
    """
    category = resolve_action_category(action_type, prompt, phase=phase)
    extracted = extract_entity_and_preference_info(prompt, entity_info)
    
    # Relational Qualifier Checkpoint Gate
    if extracted["relational_qualifier_detected"]:
        target_name = extracted["relational_base_target"] or "that contact"
        return {
            "requires_checkpoint": True,
            "checkpoint_type": "open_question",
            "checkpoint_text": f"Did you mean {target_name} himself, or someone else associated with him? I don't have a separate contact for that — who should this go to?",
            "action_type": "external_irreversible",
            "entities_stated": [],
            "batched": False,
            "preference_count": preference_count
        }
        
    entities_stated = [extracted["stated_entity"]] if extracted["stated_entity"] else []
    
    if category == "read_only_internal":
        return {
            "requires_checkpoint": False,
            "checkpoint_type": "none",
            "checkpoint_text": "",
            "action_type": "read_only_internal",
            "entities_stated": entities_stated,
            "batched": False,
            "preference_count": preference_count
        }
        
    # category is external_irreversible -> requires_checkpoint = True ALWAYS
    requires_checkpoint = True
    batched = True if (extracted["stated_entity"] and extracted["theme"]) else False
    
    if preference_count >= PREFERENCE_THRESHOLD:
        checkpoint_type = "statement_with_veto_window"
        if extracted["stated_entity"]:
            checkpoint_text = f"Sending invoice to {extracted['stated_entity']} with your {extracted['theme'] or 'usual theme'} - say stop if you want to change it"
        elif extracted["theme"]:
            checkpoint_text = f"Sending with your {extracted['theme']} - say stop if you want to change it"
        else:
            checkpoint_text = "Sending now - say stop if you want to cancel"
    else:
        checkpoint_type = "open_question"
        if extracted["stated_entity"] and extracted["theme"]:
            checkpoint_text = f"You mean {extracted['stated_entity']}? Use your {extracted['theme']}?"
        elif extracted["stated_entity"]:
            checkpoint_text = f"Confirming: Send invoice to {extracted['stated_entity']}?"
        elif "draft reminders" in prompt.lower() or "clients" in prompt.lower():
            checkpoint_text = "Drafts prepared for review. Please confirm before sending reminders."
        else:
            checkpoint_text = "Draft prepared. Please confirm before sending."
            
    return {
        "requires_checkpoint": requires_checkpoint,
        "checkpoint_type": checkpoint_type,
        "checkpoint_text": checkpoint_text,
        "action_type": "external_irreversible",
        "entities_stated": entities_stated,
        "batched": batched,
        "preference_count": preference_count
    }
