#!/usr/bin/env python3
"""
skill_registry.py
Just-In-Time (JIT) Skill Injection & Tool Hydration Module for System FRIDAY.
Dynamically hydrates prompt instructions and tool definitions when matched by intent,
and un-hydrates them post-turn to maintain strict context window SLAs (<1,800 tokens).
"""
import os
import re
import logging
from typing import Dict, List, Any, Optional

logger = logging.getLogger(__name__)

SKILLS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "skills")

# Built-in Skill Definitions
BUILTIN_SKILLS: Dict[str, Dict[str, Any]] = {
    "web_research": {
        "name": "web_research",
        "description": "Live web search, site scraping, and source synthesis.",
        "triggers": [r"\bsearch\b", r"\bgoogle\b", r"\blook up\b", r"\blatest news\b", r"\bfind online\b"],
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
        "triggers": [r"\brevenue\b", r"\btransactions?\b", r"\bdues?\b", r"\bpayments?\b", r"\bcrm\b", r"\binvoices?\b"],
        "tools": ["browser_navigate", "system_status"],
        "prompt_injection": (
            "SKILL: FINANCIAL & CRM NAVIGATOR ACTIVE\n"
            "Provide instant financial summaries and trigger client-side dashboard deep-links."
        ),
    },
    "email_management": {
        "name": "email_management",
        "description": "Unread email summarization, inbox cleaning, and thread extraction.",
        "triggers": [r"\bemail\b", r"\binbox\b", r"\bmail\b", r"\bunread\b", r"\bspam\b", r"\bpromotional\b"],
        "tools": ["list_tasks", "search_memory"],
        "prompt_injection": (
            "SKILL: EMAIL & INBOX CLEANER ACTIVE\n"
            "Summarize unread emails into Priority vs. Junk categories. Offer one-click deletion for fluff."
        ),
    },
}


def match_active_skills(prompt: str) -> List[Dict[str, Any]]:
    """Match user prompt against skill intent triggers and return active skill definitions."""
    matched = []
    text = prompt.lower()
    for skill_id, skill_data in BUILTIN_SKILLS.items():
        triggers = skill_data.get("triggers", [])
        for pattern in triggers:
            if re.search(pattern, text, re.IGNORECASE):
                matched.append(skill_data)
                break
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

    # Deduplicate tools
    unique_tools = list(dict.fromkeys(tools))
    skill_names = [s["name"] for s in active_skills]

    logger.info(f"[JIT Skill Hydration] Hydrated skills={skill_names} | tools={unique_tools}")
    return {
        "prompt_injections": "\n\n".join(injections),
        "active_tools": unique_tools,
        "matched_skill_names": skill_names,
    }
