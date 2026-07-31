import sys
import os
import time

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "api")))
import intent_router

scenarios = [
    {
        "name": "Scenario 1",
        "prompt": "Send an invoice email to Nabil about the dues, using my brand theme as usual",
        "expected_mode": "plan_mode",
    },
    {
        "name": "Scenario 2",
        "prompt": "What's outstanding from all my clients this month, and draft reminders for anyone overdue by 2+ weeks",
        "expected_mode": "plan_mode",
    },
    {
        "name": "Scenario 3",
        "prompt": "Find me the best current rate for a business loan and summarize the requirements",
        "expected_mode": "plan_mode",
    },
    {
        "name": "Scenario 4",
        "prompt": "Every Monday, check which invoices are due that week and message me a summary",
        "expected_mode": "plan_mode",
    },
    {
        "name": "Scenario 5",
        "prompt": "Read this contract PDF and tell me if anything looks off compared to our usual terms",
        "expected_mode": "plan_mode",
    },
    {
        "name": "Scenario 6",
        "prompt": "Preference learning - usual theme for Nabil",
        "expected_mode": "single_shot",
    },
    {
        "name": "Scenario 7",
        "prompt": "Where are we on the Naaz Book Depot project — give me a status",
        "expected_mode": "single_shot",
    },
    {
        "name": "Single-shot Control 1",
        "prompt": "What is Nabil's email address?",
        "expected_mode": "single_shot",
    },
    {
        "name": "Single-shot Control 2",
        "prompt": "What is my name?",
        "expected_mode": "single_shot",
    },
]

def main():
    print("==================================================")
    print("   RUNNING PHASE 1 INTENT ROUTER TEST SUITE")
    print("==================================================\n")
    
    passed_count = 0
    total_count = len(scenarios)

    for item in scenarios:
        name = item["name"]
        prompt = item["prompt"]
        expected = item["expected_mode"]

        t0 = time.perf_counter()
        result = intent_router.classify_execution_mode(prompt)
        elapsed_ms = (time.perf_counter() - t0) * 1000

        actual_mode = result.get("mode")
        reason = result.get("reason")
        steps = result.get("estimated_steps")
        irreversible = result.get("is_irreversible")

        pass_status = actual_mode == expected
        status_str = "PASS" if pass_status else "FAIL"
        if pass_status:
            passed_count += 1

        print(f"[{status_str}] {name}: '{prompt}'")
        print(f"       Expected: {expected} | Actual: {actual_mode}")
        print(f"       Reason: {reason}")
        print(f"       Estimated Steps: {steps} | Is Irreversible: {irreversible}")
        print(f"       Latency: {elapsed_ms:.4f} ms")
        print("-" * 50)

    print(f"\nSummary: {passed_count}/{total_count} PASSED")
    if passed_count == total_count:
        print("ALL PHASE 1 ROUTER TESTS PASSED SUCCESSFULLY!")
        return 0
    else:
        print("SOME TESTS FAILED!")
        return 1

if __name__ == "__main__":
    sys.exit(main())
