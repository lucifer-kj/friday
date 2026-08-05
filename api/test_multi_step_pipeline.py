#!/usr/bin/env python3
"""
Phase 1 Multi-Step Pipeline Test
Tests both simple_shot and plan_mode paths through new Manager/Synthesizer stages
"""
import asyncio
import time
import json
import os
import sys

sys.path.insert(0, r'C:\Users\USER\Documents\Builds\friday')

from api.intent_router import classify_execution_mode, should_use_groq
from api.manager_agent import break_task_into_steps
from api.synthesizer_triggers import should_use_gemini_synthesis, get_trigger_reason
from api.synthesizer_agent import GeminiSynthesizer


async def test_simple_shot_task():
    """Task that should NOT trigger Synthesizer"""
    print("\n" + "=" * 60)
    print("TEST 1: SIMPLE_SHOT TASK")
    print("=" * 60)
    prompt = "What's the weather in London?"
    
    # Step 1: Router classification
    t_start = time.time()
    classification = classify_execution_mode(prompt)
    router_latency = (time.time() - t_start) * 1000
    print(f"Classification: {classification}")
    print(f"Router latency: {router_latency:.1f}ms")
    
    # Should be simple_shot
    is_plan_mode = classification.get("mode") == "plan_mode"
    print(f"Plan mode: {is_plan_mode}")
    
    return {
        "prompt": prompt,
        "classification": classification,
        "mode": "simple_shot",
        "manager_called": False,
        "synthesizer_called": False,
        "router_latency_ms": router_latency,
        "total_latency_ms": router_latency
    }


async def test_plan_mode_without_synthesizer():
    """Complex task that should NOT trigger Synthesizer"""
    print("\n" + "=" * 60)
    print("TEST 2: PLAN_MODE WITHOUT SYNTHESIZER")
    print("=" * 60)
    prompt = "Create a backup strategy for my company"
    
    # Step 1: Router classification
    t_start = time.time()
    classification = classify_execution_mode(prompt)
    router_latency = (time.time() - t_start) * 1000
    print(f"Classification: {classification}")
    print(f"Router latency: {router_latency:.1f}ms")
    
    # Step 2: Manager agent
    print("\n--- Manager Agent ---")
    manager_start = time.time()
    try:
        steps_result = await break_task_into_steps(prompt, {
            "classification": classification,
            "prompt": prompt
        })
        manager_latency = (time.time() - manager_start) * 1000
        steps = steps_result.get("steps", [])
        print(f"Manager latency: {manager_latency:.1f}ms")
        print(f"Steps generated: {len(steps)}")
        for step in steps[:3]:
            print(f"  Step {step.get('step_number')}: {step.get('title')} ({step.get('estimated_complexity', 'N/A')})")
    except Exception as e:
        print(f"Manager error: {e}")
        manager_latency = 0
        steps = []
    
    # Step 3: Synthesizer decision
    use_synthesizer = should_use_gemini_synthesis(prompt, classification)
    trigger_reason = get_trigger_reason(prompt, classification)
    print(f"\nSynthesizer triggered: {use_synthesizer}")
    print(f"Trigger reason: {trigger_reason}")
    
    total_latency = (time.time() - t_start) * 1000
    
    return {
        "prompt": prompt,
        "classification": classification,
        "mode": "plan_mode",
        "manager_called": True,
        "manager_latency_ms": manager_latency,
        "synthesizer_called": False,
        "trigger_reason": trigger_reason,
        "router_latency_ms": router_latency,
        "total_latency_ms": total_latency
    }


async def test_plan_mode_with_synthesizer():
    """Complex task that SHOULD trigger Synthesizer"""
    print("\n" + "=" * 60)
    print("TEST 3: PLAN_MODE WITH SYNTHESIZER")
    print("=" * 60)
    prompt = "Analyze the environmental impact of the new highway construction project for the regional development authority, considering traffic patterns, air quality, noise pollution, wildlife habitat disruption, and economic benefits to surrounding communities"
    
    # Step 1: Router classification
    t_start = time.time()
    classification = classify_execution_mode(prompt)
    router_latency = (time.time() - t_start) * 1000
    print(f"Classification: {classification}")
    print(f"Router latency: {router_latency:.1f}ms")
    
    # Step 2: Manager agent
    print("\n--- Manager Agent ---")
    manager_start = time.time()
    try:
        steps_result = await break_task_into_steps(prompt, {
            "classification": classification,
            "prompt": prompt
        })
        manager_latency = (time.time() - manager_start) * 1000
        steps = steps_result.get("steps", [])
        print(f"Manager latency: {manager_latency:.1f}ms")
        print(f"Steps generated: {len(steps)}")
        for step in steps[:5]:
            print(f"  Step {step.get('step_number')}: {step.get('title')} ({step.get('estimated_complexity', 'N/A')})")
    except Exception as e:
        print(f"Manager error: {e}")
        manager_latency = 0
        steps = []
    
    # Step 3: Synthesizer decision
    use_synthesizer = should_use_gemini_synthesis(prompt, classification)
    trigger_reason = get_trigger_reason(prompt, classification)
    print(f"\nSynthesizer triggered: {use_synthesizer}")
    print(f"Trigger reason: {trigger_reason}")
    
    synthesizer_latency = 0
    if use_synthesizer:
        # Step 4: Synthesizer agent
        print("\n--- Synthesizer Agent ---")
        if os.getenv("GEMINI_API_KEY"):
            synthesizer = GeminiSynthesizer()
            synth_start = time.time()
            try:
                enhanced_result = await synthesizer.enhance_context({
                    "steps": steps_result.get("steps", []),
                    "original_prompt": prompt
                }, prompt)
                synth_latency = (time.time() - synth_start) * 1000
                enhanced_steps = enhanced_result.get("steps", [])
                print(f"Synthesizer latency: {synth_latency:.1f}ms")
                print(f"Enhanced steps: {len(enhanced_result.get('steps', []))}")
                print(f"Synthesis notes: {enhanced_result.get('synthesis_notes', 'N/A')}")
                print(f"Cross-domain insights: {len(enhanced_result.get('cross_domain_insights', []))}")
                print(f"Risk mitigation: {len(enhanced_result.get('risk_mitigation', []))}")
                synthesizer_latency = synth_latency
            except Exception as e:
                print(f"Synthesizer error: {e}")
                synthesizer_latency = 0
        else:
            print("GEMINI_API_KEY not set, skipping actual Synthesizer call")
            synthesizer_latency = 0
    
    total_latency = (time.time() - t_start) * 1000
    
    return {
        "prompt": prompt,
        "classification": classification,
        "mode": "plan_mode",
        "manager_called": True,
        "manager_latency_ms": manager_latency,
        "synthesizer_called": use_synthesizer,
        "synthesizer_latency_ms": synthesizer_latency,
        "trigger_reason": trigger_reason,
        "router_latency_ms": router_latency,
        "total_latency_ms": total_latency
    }


async def main():
    print("PHASE 1: MULTI-STEP PIPELINE TESTING")
    print("=" * 60)
    
    # Test 1: Simple shot
    simple_result = await test_simple_shot_task()
    
    # Test 2: Plan mode without synthesizer
    plan_simple_result = await test_plan_mode_without_synthesizer()
    
    # Test 3: Plan mode with synthesizer
    plan_synth_result = await test_plan_mode_with_synthesizer()
    
    # Summary
    print("\n" + "=" * 60)
    print("TEST SUMMARY")
    print("=" * 60)
    print(f"Simple shot: {simple_result['mode']} (Manager: {simple_result['manager_called']}, Synthesizer: {simple_result['synthesizer_called']})")
    print(f"  Router latency: {simple_result['router_latency_ms']:.1f}ms")
    print(f"  Total latency: {simple_result['total_latency_ms']:.1f}ms")
    
    print(f"\nPlan mode (simple): {plan_simple_result['mode']} (Manager: {plan_simple_result['manager_called']}, Synthesizer: {plan_simple_result['synthesizer_called']})")
    print(f"  Router latency: {plan_simple_result['router_latency_ms']:.1f}ms")
    print(f"  Manager latency: {plan_simple_result['manager_latency_ms']:.1f}ms")
    print(f"  Trigger reason: {plan_simple_result.get('trigger_reason', 'N/A')}")
    print(f"  Total latency: {plan_simple_result['total_latency_ms']:.1f}ms")
    
    print(f"\nPlan mode (complex): {plan_synth_result['mode']} (Manager: {plan_synth_result['manager_called']}, Synthesizer: {plan_synth_result['synthesizer_called']})")
    print(f"  Router latency: {plan_synth_result['router_latency_ms']:.1f}ms")
    print(f"  Manager latency: {plan_synth_result['manager_latency_ms']:.1f}ms")
    print(f"  Synthesizer latency: {plan_synth_result['synthesizer_latency_ms']:.1f}ms")
    print(f"  Trigger reason: {plan_synth_result.get('trigger_reason', 'N/A')}")
    print(f"  Total latency: {plan_synth_result['total_latency_ms']:.1f}ms")
    
    # Save detailed results
    results = {
        "simple_shot": simple_result,
        "plan_mode_without_synthesizer": plan_simple_result,
        "plan_mode_with_synthesizer": plan_synth_result
    }
    
    with open('/tmp/pipeline_test_results.json', 'w') as f:
        json.dump(results, f, indent=2)
    
    print(f"\nDetailed results saved to /tmp/pipeline_test_results.json")


if __name__ == "__main__":
    asyncio.run(main())