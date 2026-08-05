"""
Phase 1: Manager Agent with Agno Framework
Implementation of the Manager stage in the multi-agent pipeline
"""
import asyncio
import json
import time
from typing import Dict, List, Any

from agno.agent import Agent
from agno.models.groq import Groq

from api.groq_client import get_groq_api_key

# Get Groq API key
groq_api_key = get_groq_api_key()

# Manager Agent: Breaks multi-step tasks into ordered execution steps
manager_agent = Agent(
    model=Groq(
        id="llama-3.3-70b-versatile",  # Supported Groq model
        api_key=groq_api_key,
        temperature=0.1,
        max_tokens=2048,
    ),
    name="Manager",
    description="Analyzes multi-step tasks and breaks them into logical, sequential execution steps",
    instructions=[
        "You are an expert task coordinator and strategic planner. Your role is to analyze complex multi-step tasks and break them down into clear, actionable, ordered steps.",
        "For each task, provide:",
        "1. A clear, concise task title",
        "2. An ordered list of steps with specific, actionable descriptions",
        "3. Each step's purpose and expected outcome",
        "4. Dependencies between steps where applicable",
        "",
        "Format your response as structured JSON with the following fields:",
        "- task_id: A unique identifier for the task",
        "- title: The task title",
        "- steps: Array of step objects, each with:",
        "  - step_number: Sequential number",
        "  - title: Step title",
        "  - description: Detailed description of what this step accomplishes",
        "  - estimated_complexity: \"low\", \"medium\", or \"high\"",
        "  - dependencies: Array of step numbers this step depends on",
        "  - outcome: What successful completion of this step achieves",
        "",
        "Focus on:",
        "- Clarity and specificity in step descriptions",
        "- Logical ordering of steps",
        "- Realistic time and resource estimates",
        "- Clear success criteria for each step",
        "",
        "Remember: Your output will be parsed programmatically, so use consistent formatting."
    ],
    markdown=False,
)

async def break_task_into_steps(user_prompt: str, context: dict = None) -> dict:
    """
    Manager agent breaks a multi-step task into an ordered execution plan.
    
    Args:
        user_prompt: The original user request
        context: Additional context from previous pipeline stages
        
    Returns:
        Structured task breakdown with steps
    """
    # Prepare context for the agent
    prompt_for_agent = f"Task: {user_prompt}"
    if context:
        prompt_for_agent += f"\n\nContext: {json.dumps(context, indent=2)}"
    
    prompt_for_agent += "\n\nPlease provide the structured step breakdown in JSON format as specified in your instructions."
    
    try:
        # Call the Manager agent
        response = await manager_agent.arun(prompt_for_agent, stream=False)
        
        # Parse the response as JSON (the agent should output JSON)
        try:
            result = json.loads(response.content)
            return result
        except json.JSONDecodeError:
            # If the agent didn't output JSON, try to extract it from markdown code blocks
            import re
            json_match = re.search(r'```json\s*(.*?)\s*```', response.content, re.DOTALL)
            if json_match:
                return json.loads(json_match.group(1))
            
            # Fallback: create a simple structure from the raw response
            return {
                "task_id": f"task_{int(time.time())}",
                "title": user_prompt[:100],
                "steps": [
                    {
                        "step_number": 1,
                        "title": "Analyze Requirements",
                        "description": response.content[:500],
                        "estimated_complexity": "medium",
                        "dependencies": [],
                        "outcome": "Complete analysis of the task requirements"
                    }
                ],
                "raw_response": response.content
            }
            
    except Exception as e:
        print(f"Manager agent error: {e}")
        # Return a fallback structure
        return {
            "task_id": f"task_{int(time.time())}",
            "title": user_prompt[:100],
            "steps": [
                {
                    "step_number": 1,
                    "title": "Analyze Requirements",
                    "description": f"Parse and understand the user's request: {user_prompt}",
                    "estimated_complexity": "medium",
                    "dependencies": [],
                    "outcome": "Complete analysis of task requirements"
                }
            ],
            "agent_error": str(e)
        }

async def test_manager_agent():
    """Test the Manager agent with sample prompts"""
    test_prompts = [
        "Create a comprehensive marketing plan for launching a new software product",
        "Analyze the financial statements of a retail company and identify trends",
        "Design a database schema for an e-commerce platform"
    ]
    
    for i, prompt in enumerate(test_prompts):
        print(f"\n--- Test {i+1}: {prompt[:50]}... ---")
        result = await break_task_into_steps(prompt, {
            "test_run": True,
            "classification": {"mode": "plan_mode", "estimated_steps": 3}
        })
        
        print(f"Task ID: {result.get('task_id')}")
        print(f"Title: {result.get('title')}")
        print(f"Number of steps: {len(result.get('steps', []))}")
        
        for step in result.get('steps', [])[:3]:  # Show first 3 steps
            print(f"  Step {step.get('step_number')}: {step.get('title')}")
            print(f"    Complexity: {step.get('estimated_complexity')}")
        
        if 'agent_error' in result:
            print(f"  Note: Agent reported error - using fallback")
        
        await asyncio.sleep(0.5)

if __name__ == "__main__":
    asyncio.run(test_manager_agent())
