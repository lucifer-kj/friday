import os
import sys
import time
import json
import asyncio

# Add api path to sys.path to import modules directly
sys.path.append(os.path.join(os.path.dirname(__file__), "..", "api"))

import ack_layer
import stream_engine

def run_phase4_tests():
    print("=== STARTING PHASE 4 LATENCY-AWARE ACKNOWLEDGMENT LAYER TEST SUITE ===")
    
    # ----------------------------------------------------
    # Test 4.a: Fast Tier Ack Test (Single DB lookup scenario)
    # ----------------------------------------------------
    print("\n--- Test 4.a: Fast Tier Ack Test (Single DB lookup scenario) ---")
    ack_layer.reset_history()
    fast_steps = [{"step_id": 1, "title": "Check single DB record", "status": "pending"}]
    tier_a = ack_layer.estimate_duration_tier(steps=fast_steps, has_web_search=False, is_bulk=False)
    ack_a = ack_layer.select_ack(tier_a)
    
    print(f"  Estimated Tier: {tier_a}")
    print(f"  Selected Ack Phrase: '{ack_a}'")
    
    test_a_pass = False
    if tier_a == "fast" and ack_a in ack_layer.PHRASE_POOLS["generic_fast"]:
        test_a_pass = True
        print("  [PASS] Test 4.a Passed: Fast tier ack selected instantly for single lookup.")
    else:
        print(f"  [FAIL] Test 4.a Failed: Expected fast tier phrase, got tier={tier_a}, ack='{ack_a}'")

    # ----------------------------------------------------
    # Test 4.b: Medium Tier Ack Test (Multi-table invoice scenario)
    # ----------------------------------------------------
    print("\n--- Test 4.b: Medium Tier Ack Test (Multi-table invoice scenario) ---")
    ack_layer.reset_history()
    prompt_b = "Send an invoice email to Nabil about the dues"
    medium_steps = [
        {"step_id": 1, "title": "Check client record (Nabil)", "status": "pending"},
        {"step_id": 2, "title": "Check outstanding dues", "status": "pending"},
        {"step_id": 3, "title": "Prepare email draft", "status": "pending"}
    ]
    tier_b = ack_layer.estimate_duration_tier(steps=medium_steps, has_web_search=False, is_bulk=False, prompt=prompt_b)
    entity_b = ack_layer.extract_entity_name(prompt_b)
    ack_b = ack_layer.select_ack(tier_b, entity_name=entity_b)
    
    print(f"  Estimated Tier: {tier_b}")
    print(f"  Extracted Entity: {entity_b}")
    print(f"  Selected Ack Phrase: '{ack_b}'")
    
    test_b_pass = False
    if tier_b == "medium" and entity_b == "Nabil" and "Nabil" in ack_b:
        test_b_pass = True
        print("  [PASS] Test 4.b Passed: Medium tier selected and entity 'Nabil' inserted into ack phrase.")
    else:
        print(f"  [FAIL] Test 4.b Failed: Expected medium tier with 'Nabil', got tier={tier_b}, ack='{ack_b}'")

    # ----------------------------------------------------
    # Test 4.c: Long Tier Ack Test (Web search loan scenario)
    # ----------------------------------------------------
    print("\n--- Test 4.c: Long Tier Ack Test (Web search loan scenario) ---")
    ack_layer.reset_history()
    prompt_c = "Search web for current home loan interest rates and compare terms"
    tier_c = ack_layer.estimate_duration_tier(steps=[], has_web_search=True, is_bulk=False, prompt=prompt_c)
    ack_c = ack_layer.select_ack(tier_c)
    
    print(f"  Estimated Tier: {tier_c}")
    print(f"  Selected Ack Phrase: '{ack_c}'")
    
    test_c_pass = False
    if tier_c == "long" and ack_c in ack_layer.PHRASE_POOLS["long"]:
        test_c_pass = True
        print("  [PASS] Test 4.c Passed: Long tier ack selected for web search loan query.")
    else:
        print(f"  [FAIL] Test 4.c Failed: Expected long tier phrase, got tier={tier_c}, ack='{ack_c}'")

    # ----------------------------------------------------
    # Test 4.d: Phrase Rotation Test (5 consecutive plan-mode queries)
    # ----------------------------------------------------
    print("\n--- Test 4.d: Phrase Rotation Test (5 consecutive plan-mode queries) ---")
    ack_layer.reset_history()
    selected_phrases = []
    has_back_to_back_repeat = False
    
    for i in range(5):
        ack = ack_layer.select_ack("fast")
        selected_phrases.append(ack)
        print(f"  Query #{i+1} Ack: '{ack}'")
    
    for i in range(1, len(selected_phrases)):
        if selected_phrases[i] == selected_phrases[i-1]:
            has_back_to_back_repeat = True
            break

    test_d_pass = False
    if not has_back_to_back_repeat and len(selected_phrases) == 5:
        test_d_pass = True
        print("  [PASS] Test 4.d Passed: NO phrase repeated back-to-back across 5 consecutive queries.")
    else:
        print(f"  [FAIL] Test 4.d Failed: Back-to-back phrase repeat detected in session rotation: {selected_phrases}")

    # ----------------------------------------------------
    # Test 4.e: Long-Tier Follow-up Test (Task overrunning 10s -> max 1 follow-up)
    # ----------------------------------------------------
    print("\n--- Test 4.e: Long-Tier Follow-up Test (Task overrunning 10s) ---")
    ack_layer.reset_history()
    
    followup_calls = []
    
    async def run_long_followup_sim():
        import memory
        memory.init_db()
        task_info = memory.create_plan_task("Long test task", steps=[
            {"step_id": 1, "title": "Step 1"},
            {"step_id": 2, "title": "Step 2"},
            {"step_id": 3, "title": "Step 3"},
            {"step_id": 4, "title": "Step 4"}
        ])
        task_id = task_info["task_id"]
        
        async def on_followup(phrase):
            followup_calls.append(phrase)
            print(f"  [Sim Callback] Follow-up received: '{phrase}'")

        mon_task = asyncio.create_task(stream_engine.monitor_long_task_followup(task_id, on_followup=on_followup))
        
        print("  Waiting 11 seconds for task overrunning threshold...")
        await asyncio.sleep(11)
        
        memory.update_task_checklist(task_id, [], status="completed")
        
        await asyncio.sleep(2)
        if not mon_task.done():
            mon_task.cancel()

    asyncio.run(run_long_followup_sim())

    print(f"  Total Follow-up Calls Recorded: {len(followup_calls)}")
    if followup_calls:
        print(f"  Follow-up Phrase: '{followup_calls[0]}'")

    test_e_pass = False
    if len(followup_calls) == 1 and followup_calls[0] in ack_layer.PHRASE_POOLS["long_followup"]:
        test_e_pass = True
        print("  [PASS] Test 4.e Passed: Long-tier follow-up fired EXACTLY ONCE (no spamming).")
    else:
        print(f"  [FAIL] Test 4.e Failed: Expected exactly 1 follow-up phrase from long_followup pool, got {len(followup_calls)} calls.")

    # ----------------------------------------------------
    # Summary Report
    # ----------------------------------------------------
    print("\n==========================================")
    print("       PHASE 4 TEST SUITE SUMMARY REPORT   ")
    print("==========================================")
    print(f"a) Fast Tier Ack Test:        {'PASS' if test_a_pass else 'FAIL'}")
    print(f"b) Medium Tier Ack Test:      {'PASS' if test_b_pass else 'FAIL'}")
    print(f"c) Long Tier Ack Test:        {'PASS' if test_c_pass else 'FAIL'}")
    print(f"d) Phrase Rotation Test:      {'PASS' if test_d_pass else 'FAIL'}")
    print(f"e) Long-Tier Follow-up Test:  {'PASS' if test_e_pass else 'FAIL'}")
    print("==========================================")
    
    if test_a_pass and test_b_pass and test_c_pass and test_d_pass and test_e_pass:
        print("OVERALL RESULT: ALL TESTS PASSED")
        sys.exit(0)
    else:
        print("OVERALL RESULT: SOME TESTS FAILED")
        sys.exit(1)

if __name__ == "__main__":
    run_phase4_tests()
