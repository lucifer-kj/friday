import os
import sqlite3
import logging
from typing import Optional, Dict, Any

logger = logging.getLogger(__name__)


class EntityState:
    """In-memory state tracking Assistant (Self) and Human (User) identity & social tone."""
    def __init__(self):
        # Self Entity (The Assistant)
        self.self_name: str = "Friday"
        self.self_role: str = "AI Assistant & Technical Collaborator"
        
        # User Entity (The Human)
        self.user_name: Optional[str] = None
        self.preferred_title: str = "Sir"  # Default honorific
        self.user_role: Optional[str] = None
        self.user_facts: Dict[str, str] = {}
        
        # Cognitive Tone State: 'default', 'urgent', 'playful', 'serious'
        self.current_tone: str = "default"

    def get_entity_header(self) -> str:
        """Generate human social rules & entity boundary context for system prompts."""
        user_name_str = self.user_name if self.user_name else "Unknown (No name saved in memory yet)"
        title_str = self.preferred_title if self.preferred_title else "Sir"
        
        facts_summary = ""
        if self.user_facts:
            facts_summary = " | Facts: " + ", ".join([f"{k}: {v}" for k, v in self.user_facts.items()])

        return (
            "[SYSTEM ENTITY & HUMAN SOCIAL RULES]\n"
            f"- ASSISTANT IDENTITY (Self): {self.self_name} ({self.self_role})\n"
            f"- USER IDENTITY (Human): Name: {user_name_str} | Preferred Title/Address: '{title_str}'\n"
            f"{facts_summary}\n"
            "CRITICAL ADDRESSING RULES:\n"
            f"1. Address the user naturally as '{title_str}'.\n"
            "2. NEVER combine title and name redundantly in the same sentence (e.g. avoid 'Understood, Sir. How can I help you, Arif?').\n"
            "3. READ THE ROOM: Recognize sarcasm, banter, and stress. If the user is being sarcastic or ironic, respond to the underlying intent, not literal words. If stressed/urgent, drop banter and focus with crisp precision."
        )


# Global Entity State Singleton
entity_state = EntityState()


def load_user_identity_from_db():
    """Load stored user identity & title facts from SQLite database into RAM on startup."""
    from memory import get_db_connection
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT content, category FROM notes WHERE category IN ('user_identity', 'user_preference')")
        rows = cursor.fetchall()
        conn.close()

        for r in rows:
            fact = r["content"]
            fact_lower = fact.lower()
            if "preferred title is " in fact_lower:
                title = fact[fact_lower.index("preferred title is ") + 19:].strip(" \t\n\r!?.")
                if title:
                    entity_state.preferred_title = title.capitalize()
                    logger.info(f"[Identity Manager] Loaded Preferred Title from DB: '{entity_state.preferred_title}'")
            elif "my name is " in fact_lower:
                name = fact[fact_lower.index("my name is ") + 11:].strip(" \t\n\r!?.")
                if name:
                    entity_state.user_name = name.capitalize()
                    logger.info(f"[Identity Manager] Loaded User Name from DB: '{entity_state.user_name}'")

    except Exception as e:
        logger.warning(f"Failed to load user identity from DB: {e}")


def set_user_name(name: str):
    """Set user name in RAM and persist to vector memory."""
    clean_name = name.strip(" \t\n\r!?.").capitalize()
    if clean_name and clean_name.lower() not in ("friday", "sir", "master", "boss"):
        entity_state.user_name = clean_name
        from memory import upsert_semantic_memory
        upsert_semantic_memory(f"User's name is {clean_name}", category="user_identity", importance=3)
        logger.info(f"[Identity Manager] Set and Persisted User Name: '{clean_name}'")


def set_preferred_title(title: str):
    """Set user preferred honorific title in RAM and persist to vector memory."""
    clean_title = title.strip(" \t\n\r!?.").capitalize()
    if clean_title:
        entity_state.preferred_title = clean_title
        from memory import upsert_semantic_memory
        upsert_semantic_memory(f"User's preferred title is {clean_title}", category="user_preference", importance=3)
        logger.info(f"[Identity Manager] Set and Persisted Preferred Title: '{clean_title}'")
