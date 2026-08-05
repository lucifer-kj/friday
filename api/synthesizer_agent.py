"""
Phase 1: Synthesizer Agent with Gemini
Enhances multi-step task context with additional synthesis using Gemini 1.5 Pro.
"""
import asyncio
import json
import os
import time
import logging
from typing import Dict, Any, List

logger = logging.getLogger(__name__)

# Optional Gemini import - will fail gracefully if not available
try:
    import google.generativeai as genai
    GEMINI_AVAILABLE = True
except ImportError:
    GEMINI_AVAILABLE = False
    logger.warning("google-generativeai not installed, Synthesizer will be disabled")


class GeminiSynthesizer:
    """
    Gemini Synthesizer agent that enhances multi-step task context.
    
    Takes the step breakdown from the Manager agent and adds:
    - Cross-domain insights and connections
    - Enhanced clarity and coherence of the plan
    - Additional considerations and risk factors
    - Improved step ordering and dependencies
    """
    
    def __init__(self, api_key: str = None):
        if not GEMINI_AVAILABLE:
            raise ImportError("google-generativeai package not installed. Run: pip install google-generativeai")
        
        self.api_key = api_key or os.getenv("GEMINI_API_KEY")
        if not self.api_key:
            raise ValueError("GEMINI_API_KEY not provided and not found in environment")
        
        genai.configure(api_key=self.api_key)
        
        # Use Gemini 1.5 Pro for best synthesis quality
        self.model = genai.GenerativeModel(
            model_name="gemini-1.5-pro-latest",
            generation_config={
                "temperature": 0.2,
                "top_p": 0.8,
                "top_k": 40,
                "max_output_tokens": 4096,
            }
        )
        
        self.system_prompt = """You are an expert synthesis agent. Your role is to take a multi-step task breakdown and enhance it with additional insights, connections, and clarity.

Given a set of steps from a Manager agent, you should:
1. Identify cross-domain connections and dependencies
2. Add missing steps or considerations (risk mitigation, validation, monitoring)
3. Improve step ordering for logical flow
4. Add risk mitigation and quality checkpoints
5. Enhance clarity and specificity of each step
6. Identify potential parallelization opportunities
7. Suggest resource requirements and timeline estimates

Your output MUST be valid JSON with the same structure as the input:
{
    "steps": [
        {
            "step_number": 1,
            "title": "Step title",
            "description": "Enhanced description with additional insights",
            "estimated_complexity": "low|medium|high",
            "dependencies": [1, 2],
            "outcome": "What successful completion achieves",
            "risk_factors": ["risk1", "risk2"],
            "quality_checks": ["check1", "check2"],
            "parallelizable": true/false,
            "estimated_duration_minutes": 30
        }
    ],
    "synthesis_notes": "Summary of enhancements made",
    "cross_domain_insights": ["insight1", "insight2"],
    "risk_mitigation": ["mitigation1", "mitigation2"]
}

IMPORTANT: 
- Preserve all original step numbers and titles
- Only enhance, do not remove or reorder unless clearly beneficial
- Add value through synthesis, not just reformatting
- Focus on practical, actionable enhancements
"""

    async def enhance_context(self, context: Dict[str, Any], original_prompt: str) -> Dict[str, Any]:
        """
        Enhance the step breakdown with additional synthesis.
        
        Args:
            context: Dict containing 'steps' and 'original_prompt'
            original_prompt: The user's original request
            
        Returns:
            Enhanced context with synthesized steps and additional insights
        """
        if not GEMINI_AVAILABLE:
            logger.warning("Gemini not available, returning original context")
            return context
        
        steps = context.get("steps", [])
        if not steps:
            return context
        
        # Prepare the prompt for Gemini
        synthesis_prompt = f"""Original user request: {original_prompt}

Current step breakdown from Manager agent:
{json.dumps(steps, indent=2)}

Please enhance this step breakdown with additional synthesis, cross-domain insights, and practical enhancements as specified in your system instructions."""

        try:
            start_time = time.time()
            
            # Call Gemini
            response = await asyncio.wait_for(
                self._generate_content_async(synthesis_prompt),
                timeout=30.0
            )
            
            latency_ms = (time.time() - start_time) * 1000
            logger.info(f"[Gemini Synthesizer] Completed in {latency_ms:.1f}ms")
            
            # Parse the response
            enhanced = self._parse_response(response)
            return enhanced
            
        except asyncio.TimeoutError:
            logger.error("[Gemini Synthesizer] Timeout after 30s")
            return context
        except Exception as e:
            logger.error(f"[Gemini Synthesizer] Error: {e}")
            return context

    async def _generate_content_async(self, prompt: str) -> str:
        """Async wrapper for Gemini content generation."""
        loop = asyncio.get_event_loop()
        response = await loop.run_in_executor(
            None,
            lambda: self.model.generate_content(
                self.system_prompt + "\n\n" + prompt
            )
        )
        return response.text

    def _parse_response(self, response_text: str) -> Dict[str, Any]:
        """Parse Gemini response, handling various formats."""
        try:
            # Try direct JSON parse
            return json.loads(response_text)
        except json.JSONDecodeError:
            pass
        
        # Try to extract JSON from markdown code blocks
        import re
        json_match = re.search(r'```json\s*(.*?)\s*```', response_text, re.DOTALL)
        if json_match:
            try:
                return json.loads(json_match.group(1))
            except json.JSONDecodeError:
                pass
        
        # Try to extract any JSON-like structure
        json_match = re.search(r'\{.*\}', response_text, re.DOTALL)
        if json_match:
            try:
                return json.loads(json_match.group(0))
            except json.JSONDecodeError:
                pass
        
        # Fallback: return a basic enhanced structure
        logger.warning("[Gemini Synthesizer] Could not parse response, returning fallback")
        return {
            "steps": [],
            "synthesis_notes": "Failed to parse Gemini response",
            "cross_domain_insights": [],
            "risk_mitigation": []
        }


async def test_synthesizer():
    """Test the Synthesizer with sample contexts."""
    if not GEMINI_AVAILABLE:
        print("Gemini not available, skipping test")
        return
    
    if not os.getenv("GEMINI_API_KEY"):
        print("GEMINI_API_KEY not set, skipping test")
        return
    
    synthesizer = GeminiSynthesizer()
    
    test_contexts = [
        {
            "steps": [
                {"step_number": 1, "title": "Analyze market requirements", "description": "Research target market", "estimated_complexity": "medium", "dependencies": [], "outcome": "Market analysis report"},
                {"step_number": 2, "title": "Design architecture", "description": "Create system architecture", "estimated_complexity": "high", "dependencies": [1], "outcome": "Architecture document"},
                {"step_number": 3, "title": "Implement core modules", "description": "Build core system modules", "estimated_complexity": "high", "dependencies": [2], "outcome": "Working system"},
                {"step_number": 4, "title": "Test and deploy", "description": "Run tests and deploy", "estimated_complexity": "medium", "dependencies": [3], "outcome": "Deployed system"}
            ],
            "original_prompt": "Build a comprehensive e-commerce platform with payment processing, inventory management, and user accounts"
        }
    ]
    
    for i, ctx in enumerate(test_contexts):
        print(f"\n--- Test {i+1} ---")
        result = await synthesizer.enhance_context(ctx, ctx["original_prompt"])
        print(f"Enhanced steps: {len(result.get('steps', []))}")
        print(f"Synthesis notes: {result.get('synthesis_notes', 'N/A')}")
        print(f"Cross-domain insights: {len(result.get('cross_domain_insights', []))}")


if __name__ == "__main__":
    asyncio.run(test_synthesizer())