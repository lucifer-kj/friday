#!/usr/bin/env python3
"""
Phase 1: Resource Impact Measurement
Measures actual RAM/CPU impact of running Agno's orchestration layer
alongside existing llama-server + Piper + FastAPI processes.
"""
import asyncio
import psutil
import time
import json
import sys

sys.path.insert(0, r'C:\Users\USER\Documents\Builds\friday')

from api.manager_agent import break_task_into_steps
from api.synthesizer_triggers import should_use_gemini_synthesis
from api.synthesizer_agent import GeminiSynthesizer


class PipelineResourceTracker:
    def __init__(self):
        self.process = psutil.Process()
        
    def get_current_usage(self):
        return {
            "cpu_percent": self.process.cpu_percent(interval=0.1),
            "memory_mb": self.process.memory_info().rss / 1024 / 1024,
            "memory_percent": self.process.memory_percent(),
            "threads": self.process.num_threads()
        }
    
    async def measure_pipeline_step(self, step_name: str, func):
        """Measure resources for a pipeline step"""
        # Get baseline
        baseline = self.get_current_usage()
        start_time = time.time()
        
        try:
            result = await func()
            end_time = time.time()
            end_resources = self.get_current_usage()
            
            return {
                "result": result,
                "latency_ms": (end_time - start_time) * 1000,
                "resources_before": baseline,
                "resources_after": end_resources,
                "resource_delta": {
                    "cpu_percent": end_resources["cpu_percent"] - baseline["cpu_percent"],
                    "memory_mb": end_resources["memory_mb"] - baseline["memory_mb"],
                    "threads": end_resources["threads"] - baseline["threads"]
                }
            }
        except Exception as e:
            end_time = time.time()
            end_resources = self.get_current_usage()
            return {
                "error": str(e),
                "latency_ms": (end_time - start_time) * 1000,
                "resources_before": baseline,
                "resources_after": end_resources,
                "resource_delta": {
                    "cpu_percent": end_resources["cpu_percent"] - baseline["cpu_percent"],
                    "memory_mb": end_resources["memory_mb"] - baseline["memory_mb"],
                    "threads": end_resources["threads"] - baseline["threads"]
                }
            }


async def measure_router():
    """Measure intent router resource usage"""
    from api.intent_router import classify_execution_mode
    
    tracker = PipelineResourceTracker()
    
    async def router_task():
        return classify_execution_mode("Analyze the environmental impact of the new highway construction project")
    
    return await PipelineResourceTracker().measure_pipeline_step("router", router_task)


async def measure_manager_agent():
    """Measure Manager agent resource usage"""
    from api.manager_agent import break_task_into_steps
    
    async def manager_task():
        return await break_task_into_steps(
            "Analyze the environmental impact of the new highway construction project",
            {"classification": {"mode": "plan_mode", "estimated_steps": 5}}
        )
    
    return await PipelineResourceTracker().measure_pipeline_step("manager", manager_task)


async def measure_synthesizer_agent():
    """Measure Synthesizer agent resource usage (if GEMINI_API_KEY available)"""
    import os
    if not os.getenv("GEMINI_API_KEY"):
        return {"skipped": True, "reason": "GEMINI_API_KEY not set"}
    
    from api.synthesizer_agent import GeminiSynthesizer
    
    async def synth_task():
        synthesizer = GeminiSynthesizer()
        return await synthesizer.enhance_context({
            "steps": [
                {"step_number": 1, "title": "Data Collection", "description": "Collect data", "estimated_complexity": "medium", "dependencies": [], "outcome": "Data collected"},
                {"step_number": 2, "title": "Analysis", "description": "Analyze data", "estimated_complexity": "high", "dependencies": [1], "outcome": "Analysis complete"},
            ],
            "original_prompt": "Test prompt"
        }, "Test prompt")
    
    return await PipelineResourceTracker().measure_pipeline_step("synthesizer", synth_task)


async def measure_full_pipeline():
    """Measure full pipeline with router + manager + synthesizer"""
    from api.intent_router import classify_execution_mode
    from api.manager_agent import break_task_into_steps
    from api.synthesizer_triggers import should_use_gemini_synthesis
    
    async def full_pipeline_task():
        prompt = "Analyze the environmental impact of the new highway construction project for the regional development authority"
        
        # Router
        classification = classify_execution_mode(prompt)
        
        # Manager
        manager_result = await break_task_into_steps(prompt, {"classification": classification})
        
        # Synthesizer check
        use_synthesizer = should_use_gemini_synthesis(prompt, classification)
        
        return {
            "classification": classification,
            "manager_steps": len(manager_result.get("steps", [])),
            "synthesizer_triggered": use_synthesizer
        }
    
    return await PipelineResourceTracker().measure_pipeline_step("full_pipeline", full_pipeline_task)


async def main():
    print("PHASE 1: RESOURCE IMPACT MEASUREMENT")
    print("=" * 60)
    
    # Get baseline system info
    process = psutil.Process()
    print(f"Baseline: CPU={process.cpu_percent(interval=0.1):.1f}%, "
          f"Memory={process.memory_info().rss/1024/1024:.1f}MB, "
          f"Threads={process.num_threads()}")
    
    # Warm up
    print("\nWarming up...")
    try:
        from api.intent_router import classify_execution_mode
        classify_execution_mode("warmup prompt")
    except:
        pass
    
    await asyncio.sleep(1)
    
    # Measure each component
    print("\n1. Measuring Router...")
    router_result = await measure_router()
    print(f"   Latency: {router_result.get('latency_ms', 0):.1f}ms")
    print(f"   CPU Delta: {router_result.get('resource_delta', {}).get('cpu_percent', 0):.1f}%")
    print(f"   Memory Delta: {router_result.get('resource_delta', {}).get('memory_mb', 0):.1f}MB")
    
    await asyncio.sleep(1)
    
    print("\n2. Measuring Manager Agent...")
    manager_result = await measure_manager_agent()
    print(f"   Latency: {manager_result.get('latency_ms', 0):.1f}ms")
    print(f"   CPU Delta: {manager_result.get('resource_delta', {}).get('cpu_percent', 0):.1f}%")
    print(f"   Memory Delta: {manager_result.get('resource_delta', {}).get('memory_mb', 0):.1f}MB")
    
    await asyncio.sleep(1)
    
    print("\n3. Measuring Synthesizer Agent...")
    synth_result = await measure_synthesizer_agent()
    if synth_result.get("skipped"):
        print(f"   Skipped: {synth_result['reason']}")
    else:
        print(f"   Latency: {synth_result.get('latency_ms', 0):.1f}ms")
        print(f"   CPU Delta: {synth_result.get('resource_delta', {}).get('cpu_percent', 0):.1f}%")
        print(f"   Memory Delta: {synth_result.get('resource_delta', {}).get('memory_mb', 0):.1f}MB")
    
    await asyncio.sleep(1)
    
    print("\n4. Measuring Full Pipeline...")
    pipeline_result = await measure_full_pipeline()
    print(f"   Latency: {pipeline_result.get('latency_ms', 0):.1f}ms")
    print(f"   CPU Delta: {pipeline_result.get('resource_delta', {}).get('cpu_percent', 0):.1f}%")
    print(f"   Memory Delta: {pipeline_result.get('resource_delta', {}).get('memory_mb', 0):.1f}MB")
    
    # Summary
    print("\n" + "=" * 60)
    print("RESOURCE IMPACT SUMMARY")
    print("=" * 60)
    print(f"Router:         {router_result.get('latency_ms', 0):.1f}ms | CPU: {router_result.get('resource_delta', {}).get('cpu_percent', 0):.1f}% | Mem: {router_result.get('resource_delta', {}).get('memory_mb', 0):.1f}MB")
    print(f"Manager Agent:  {manager_result.get('latency_ms', 0):.1f}ms | CPU: {manager_result.get('resource_delta', {}).get('cpu_percent', 0):.1f}% | Mem: {manager_result.get('resource_delta', {}).get('memory_mb', 0):.1f}MB")
    if not synth_result.get("skipped"):
        print(f"Synthesizer:    {synth_result.get('latency_ms', 0):.1f}ms | CPU: {synth_result.get('resource_delta', {}).get('cpu_percent', 0):.1f}% | Mem: {synth_result.get('resource_delta', {}).get('memory_mb', 0):.1f}MB")
    else:
        print(f"Synthesizer:    SKIPPED (no GEMINI_API_KEY)")
    print(f"Full Pipeline:  {pipeline_result.get('latency_ms', 0):.1f}ms | CPU: {pipeline_result.get('resource_delta', {}).get('cpu_percent', 0):.1f}% | Mem: {pipeline_result.get('resource_delta', {}).get('memory_mb', 0):.1f}MB")
    
    # Save results
    results = {
        "router": router_result,
        "manager": manager_result,
        "synthesizer": synth_result,
        "full_pipeline": pipeline_result
    }
    
    with open('/tmp/resource_impact_results.json', 'w') as f:
        json.dump(results, f, indent=2, default=str)
    
    print(f"\nResults saved to /tmp/resource_impact_results.json")


if __name__ == "__main__":
    asyncio.run(main())