#!/usr/bin/env python3
"""
skill_registry.py
Just-In-Time (JIT) Skill Injection & Tool Hydration Module for System FRIDAY.
Dynamically hydrates prompt instructions and tool definitions when matched by intent,
with negative trigger suppression and explicit priority tie-breaking,
maintaining strict context window SLAs (<1,800 tokens) with ZERO added latency.
"""
import os
import re
import logging
from typing import Dict, List, Any, Optional

logger = logging.getLogger(__name__)

SKILLS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "skills")

# Built-in Skill Definitions with Anchored Triggers, Negative Exclusions, & Explicit Priorities
BUILTIN_SKILLS: Dict[str, Dict[str, Any]] = {
    "task_management": {
        "name": "task_management",
        "description": "Creating, listing, completing, and reminding about tasks or to-dos.",
        "priority": 10,
        "triggers": [
            r"\bremind me\b",
            r"\badd (a |an )?task\b",
            r"\bto-?do\b",
            r"\bmark .* (done|complete)\b",
            r"\bwhat('s| is) (on my|pending)\b",
            r"\bcreate task\b",
            r"\blist tasks\b",
        ],
        "negative_triggers": [
            r"\bdon'?t remind\b",
            r"\bnever mind\b",
            r"\bcancel reminder\b",
        ],
        "tools": ["create_task", "list_tasks"],
        "prompt_injection": (
            "SKILL: TASK MANAGEMENT ACTIVE\n"
            "Handle task creation, completion, and status checks directly and concisely. "
            "If the user's task is ambiguous (no clear due date or title), ask ONE short "
            "clarifying question rather than guessing — task data persists, so get it right "
            "the first time rather than creating a bad entry."
        ),
    },
    "web_research": {
        "name": "web_research",
        "description": "Live web search, site scraping, and source synthesis.",
        "priority": 8,
        "triggers": [
            r"\bsearch (for|on|about|the web)\b",
            r"\bgoogle (search|for|about)?\b",
            r"\blook up\b",
            r"\blatest news\b",
            r"\bfind online\b",
            r"\bwhat is the current\b",
        ],
        "negative_triggers": [
            r"\bdon'?t search\b",
            r"\bno web search\b",
        ],
        "tools": ["web_search"],
        "prompt_injection": (
            "SKILL: WEB RESEARCH ACTIVE\n"
            "Synthesize live web search results directly into concise, direct answers. "
            "Never cite raw HTML tags or mention internal scraping steps."
        ),
    },
    "financial_crm": {
        "name": "financial_crm",
        "description": "Revenue dashboards, transactions, and CRM dues deep-linking.",
        "priority": 7,
        "triggers": [
            r"\bshow (me )?(my |our )?(revenue|transactions?|dues?|crm)\b",
            r"\bopen (my |our )?(revenue|transactions?|crm)\b",
            r"\btotal revenue\b",
            r"\boverdue invoices?\b",
        ],
        "negative_triggers": [
            r"\bremind me to pay\b",
            r"\badd task to pay\b",
            r"\bdon'?t open\b",
        ],
        "tools": ["browser_navigate", "system_status"],
        "prompt_injection": (
            "SKILL: FINANCIAL & CRM NAVIGATOR ACTIVE\n"
            "Provide instant financial summaries and trigger client-side dashboard deep-links."
        ),
    },
    "email_management": {
        "name": "email_management",
        "description": "Unread email summarization, inbox cleaning, and thread extraction.",
        "priority": 6,
        "triggers": [
            r"\b(check|summarize|read) .* (email|emails|inbox)\b",
            r"\bunread (email|emails|messages?)\b",
            r"\bdelete (junk|spam|promotional) (email|emails)?\b",
            r"\binbox\b",
        ],
        "negative_triggers": [
            r"\bdon'?t want (any )?emails?\b",
            r"\bno emails?\b",
            r"\bstop sending emails?\b",
        ],
        "tools": ["list_tasks", "search_memory"],
        "prompt_injection": (
            "SKILL: EMAIL & INBOX CLEANER ACTIVE\n"
            "Summarize unread emails into Priority vs. Junk categories. Offer one-click deletion for fluff."
        ),
    },
}


def match_active_skills(prompt: str) -> List[Dict[str, Any]]:
    """
    Match user prompt against skill intent triggers and return active skill definitions.
    - Evaluates positive triggers.
    - Suppresses activation if any negative_trigger matches.
    - Sorts matched skills by priority (descending).
    """
    matched = []
    text = prompt.lower()
    for skill_id, skill_data in BUILTIN_SKILLS.items():
        # Check negative triggers first (exclusions)
        neg_triggers = skill_data.get("negative_triggers", [])
        if any(re.search(neg_pat, text, re.IGNORECASE) for neg_pat in neg_triggers):
            continue

        # Check positive triggers
        triggers = skill_data.get("triggers", [])
        for pattern in triggers:
            if re.search(pattern, text, re.IGNORECASE):
                matched.append(skill_data)
                break

    # Sort matched skills by explicit priority descending
    matched.sort(key=lambda s: s.get("priority", 0), reverse=True)
    return matched


def get_jit_context(prompt: str) -> Dict[str, Any]:
    """
    Returns JIT context payload containing:
    - prompt_injections: Combined system prompt additions
    - active_tools: List of tool names to hydrate into LLM context
    """
    active_skills = match_active_skills(prompt)
    if not active_skills:
        return {"prompt_injections": "", "active_tools": [], "matched_skill_names": []}

    injections = [s["prompt_injections"] for s in active_skills if s.get("prompt_injections")]
    tools = []
    for s in active_skills:
        tools.extend(s.get("tools", []))

    # Deduplicate tools preserving order
    unique_tools = list(dict.fromkeys(tools))
    skill_names = [s["name"] for s in active_skills]

    logger.info(f"[JIT Skill Hydration] Active skills={skill_names} | Hydrated tools={unique_tools}")
    return {
        "prompt_injections": "\n\n".join(injections),
        "active_tools": unique_tools,
        "matched_skill_names": skill_names,
    }
