"""
Phase 1: Synthesizer Agent Trigger Conditions
Determines when the Gemini Synthesizer should be invoked for enhanced context synthesis.
"""
from typing import Dict, Any


def should_use_gemini_synthesis(prompt_text: str, 
                               classification: Dict[str, Any],
                               agent_output: Dict[str, Any] = None) -> bool:
    """
    DETERMINISTIC TRIGGER RULE for Gemini Synthesizer.
    
    Use Gemini when ANY of the following conditions are met:
    1. Cross-domain reasoning detected (multiple distinct domains)
    2. More than 3 steps with interdependent sub-tasks
    3. Specific trigger words indicating synthesis/analysis needed
    4. Context length > 1000 characters requiring multi-source synthesis
    5. Ambiguous scope requiring multi-perspective synthesis
    
    Reasoning: Gemini excels at complex, multi-source synthesis that Groq's 
    model may handle less effectively. This rule ensures high-value use cases
    while avoiding unnecessary API costs for simple tasks.
    
    Returns:
        bool: True if Synthesizer should be invoked, False otherwise
    """
    
    if not prompt_text:
        return False
    
    prompt_lower = prompt_text.lower()
    
    # 1. Complex cross-domain synthesis indicators
    synthesis_markers = [
        "compare", "analyze", "synthesize", "integrate", "consolidate", 
        "evaluate", "assess", "determine", "analyze implications",
        "correlate", "cross-reference", "multi-perspective", "holistic"
    ]
    if any(marker in prompt_lower for marker in synthesis_markers):
        return True
    
    # 2. Multiple distinct domains (detected by keywords)
    domains = {
        "legal": ["law", "legal", "regulation", "compliance", "contract", "litigation", "policy"],
        "technical": ["technical", "system", "architecture", "implementation", "code", "algorithm", "engineering"],
        "financial": ["financial", "budget", "cost", "revenue", "investment", "roi", "profit", "loss"],
        "geographic": ["location", "geographic", "regional", "map", "spatial", "site selection", "location analysis"],
        "environmental": ["environmental", "sustainability", "climate", "impact", "assessment", "ecological"],
        "medical": ["medical", "health", "diagnosis", "treatment", "clinical", "patient", "healthcare"],
        "strategic": ["strategy", "strategic", "roadmap", "planning", "vision", "long-term", "objective"],
        "operational": ["operations", "operational", "process", "workflow", "efficiency", "optimization"],
    }
    
    active_domains = [
        domain for domain, keywords in domains.items() 
        if any(kw in prompt_lower for kw in keywords)
    ]
    
    # If 2 or more distinct domains detected, trigger synthesis
    if len(active_domains) >= 2:
        return True
    
    # 3. Multiple step indicators (complex multi-step workflows)
    estimated_steps = classification.get("estimated_steps", 1)
    if estimated_steps > 3:
        return True
    
    # 4. Context complexity - long prompts requiring synthesis
    if len(prompt_text) > 1000:
        return True
    
    # 5. Ambiguous scope - no clear single domain, likely needs synthesis
    if len(active_domains) == 0:
        # Fall back to complex keyword detection
        complex_keywords = [
            "complex", "comprehensive", "detailed", "thorough", "complete", 
            "full analysis", "deep dive", "end-to-end", "end to end"
        ]
        if any(kw in prompt_lower for kw in complex_keywords):
            return True
    
    # 6. Agent output complexity - if Manager produced many interdependent steps
    if agent_output:
        manager_steps = agent_output.get("steps", [])
        if len(manager_steps) > 3:
            # Check for interdependencies
            for step in manager_steps:
                deps = step.get("dependencies", [])
                if len(deps) > 1:
                    return True
    
    return False


def get_trigger_reason(prompt_text: str, classification: Dict[str, Any], agent_output: Dict[str, Any] = None) -> str:
    """Returns a human-readable reason for why the Synthesizer was triggered."""
    
    if not prompt_text:
        return "No prompt provided"
    
    prompt_lower = prompt_text.lower()
    reasons = []
    
    synthesis_markers = [
        "compare", "analyze", "synthesize", "integrate", "consolidate", 
        "evaluate", "assess", "determine", "analyze implications"
    ]
    if any(marker in prompt_lower for marker in synthesis_markers):
        reasons.append("Synthesis keywords detected")
    
    domains = {
        "legal": ["law", "legal", "regulation", "compliance", "contract", "litigation"],
        "technical": ["technical", "system", "architecture", "implementation", "code", "algorithm"],
        "financial": ["financial", "budget", "cost", "revenue", "investment", "roi"],
        "geographic": ["location", "geographic", "regional", "map", "spatial", "site selection"],
        "environmental": ["environmental", "sustainability", "climate", "impact", "assessment"],
        "medical": ["medical", "health", "diagnosis", "treatment", "clinical", "patient"],
    }
    
    active_domains = [
        domain for domain, keywords in domains.items() 
        if any(kw in prompt_lower for kw in keywords)
    ]
    
    if len(active_domains) >= 2:
        reasons.append(f"Multi-domain: {', '.join(active_domains)}")
    
    estimated_steps = classification.get("estimated_steps", 1)
    if estimated_steps > 3:
        reasons.append(f"Complex workflow ({estimated_steps} steps)")
    
    if len(prompt_text) > 1000:
        reasons.append(f"Long context ({len(prompt_text)} chars)")
    
    if agent_output and len(agent_output.get("steps", [])) > 3:
        reasons.append("Manager produced many interdependent steps")
    
    if not reasons:
        reasons.append("No specific trigger matched")
    
    return "; ".join(reasons)