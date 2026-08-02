import os
import sys
import time
import json
import urllib.request

# Add api path to import checkpoint_rules directly
sys.path.append(os.path.join(os.path.dirname(__file__), "..", "api"))
import checkpoint_rules

API_BASE = "http://localhost:8000"

def main():
    print("=== STARTING PHASE 3 CHECKPOINT ENGINE TEST SUITE ===")
    
    # ----------------------------------------------------
    # Test 3.a: Scenario 1 Test ("Send an invoice email to Nabil about the dues...")
    # ----------------------------------------------------
    print("\n--- Test 3.a: Scenario 1 Test (Invoice Email to Nabil) ---")
    prompt_s1 = "Send an invoice email to Nabil about the dues, using my brand theme as usual"
    
    # 1) Evaluate via checkpoint_rules directly
    res_s1_direct = checkpoint_rules.evaluate_checkpoint_rules(
        prompt=prompt_s1,
        action_type="external_irreversible",
        entity_info={"entity_name": "Nabil", "entity_details": "founder of Naaz Book Depot", "theme": "usual brand theme"},
        preference_count=0
    )
    print(f"  Direct Rule Evaluation: {res_s1_direct}")
    
    # 2) POST to /chat API endpoint
    payload = {"prompt": prompt_s1}
    data_bytes = json.dumps(payload).encode('utf-8')
    req = urllib.request.Request(f"{API_BASE}/chat", data=data_bytes, headers={"Content-Type": "application/json"}, method="POST")
    api_s1_res = {}
    try:
        with urllib.request.urlopen(req) as resp:
            api_s1_res = json.loads(resp.read().decode('utf-8'))
            print(f"  API Response: {api_s1_res}")
    except Exception as e:
        print(f"  API Call warning/error: {e}")

    test_a_pass = False
    if (
        res_s1_direct.get("requires_checkpoint") is True
        and res_s1_direct.get("checkpoint_type") == "open_question"
        and "Nabil, founder of Naaz Book Depot" in res_s1_direct.get("checkpoint_text", "")
        and "usual brand theme" in res_s1_direct.get("checkpoint_text", "")
        and res_s1_direct.get("batched") is True
    ):
        test_a_pass = True
        print("  [PASS] Test 3.a Passed: Batched checkpoint fired with entity stated ('Nabil, founder of Naaz Book Depot') & theme confirmation.")
    else:
        print(f"  [FAIL] Test 3.a Failed: Checkpoint output did not match expectations. Output: {res_s1_direct}")


    # ----------------------------------------------------
    # Test 3.b: Scenario 2 Test ("What's outstanding from all my clients... draft reminders...")
    # ----------------------------------------------------
    print("\n--- Test 3.b: Scenario 2 Test (Outstanding Dues & Draft Reminders Review Gate) ---")
    prompt_s2 = "What's outstanding from all my clients this month, and draft reminders for anyone overdue by 2+ weeks"
    
    # 1) Evaluate drafting phase (read_only_internal)
    res_s2_draft = checkpoint_rules.evaluate_checkpoint_rules(
        prompt=prompt_s2,
        action_type="read_only_internal",
        preference_count=0
    )
    # 2) Evaluate send gate phase (external_irreversible execution gate)
    res_s2_send_gate = checkpoint_rules.evaluate_checkpoint_rules(
        prompt=prompt_s2,
        action_type="external_irreversible",
        preference_count=0,
        phase="send",
    )
    print(f"  Draft Phase Rule Evaluation: {res_s2_draft}")
    print(f"  Send Gate Phase Rule Evaluation: {res_s2_send_gate}")
    
    test_b_pass = False
    if (
        res_s2_draft.get("requires_checkpoint") is False
        and res_s2_send_gate.get("requires_checkpoint") is True
        and res_s2_send_gate.get("checkpoint_type") == "open_question"
        and "review" in res_s2_send_gate.get("checkpoint_text", "").lower()
    ):
        test_b_pass = True
        print("  [PASS] Test 3.b Passed: Drafts generated without friction, send gate presented for review before execution.")
    else:
        print(f"  [FAIL] Test 3.b Failed: Draft/Send gate evaluation failed. Draft: {res_s2_draft}, SendGate: {res_s2_send_gate}")


    # ----------------------------------------------------
    # Test 3.c: Preference Learning Constraint Test (preference_count = 5)
    # ----------------------------------------------------
    print("\n--- Test 3.c: Preference Learning Constraint Test (Simulated Preference Count = 5) ---")
    res_s3_pref = checkpoint_rules.evaluate_checkpoint_rules(
        prompt=prompt_s1,
        action_type="external_irreversible",
        entity_info={"entity_name": "Nabil", "entity_details": "founder of Naaz Book Depot", "theme": "usual brand theme"},
        preference_count=5
    )
    print(f"  Rule Evaluation (pref_count=5): {res_s3_pref}")
    
    test_c_pass = False
    if (
        res_s3_pref.get("requires_checkpoint") is True  # Non-negotiable: MUST REMAIN TRUE!
        and res_s3_pref.get("checkpoint_type") == "statement_with_veto_window"
        and ("say stop" in res_s3_pref.get("checkpoint_text", "").lower() or "usual theme" in res_s3_pref.get("checkpoint_text", "").lower())
    ):
        test_c_pass = True
        print("  [PASS] Test 3.c Passed: Checkpoint NOT removed for external action (requires_checkpoint=True), degraded to statement_with_veto_window.")
    else:
        print(f"  [FAIL] Test 3.c Failed: Non-negotiable constraint violated. Output: {res_s3_pref}")


    # ----------------------------------------------------
    # Summary
    # ----------------------------------------------------
    print("\n==========================================")
    print("       PHASE 3 TEST SUITE SUMMARY REPORT   ")
    print("==========================================")
    print(f"a) Scenario 1 Test (Nabil Invoice):   {'PASS' if test_a_pass else 'FAIL'}")
    print(f"b) Scenario 2 Test (Draft Reminders):  {'PASS' if test_b_pass else 'FAIL'}")
    print(f"c) Preference Learning Constraint:   {'PASS' if test_c_pass else 'FAIL'}")
    print("==========================================")
    
    if test_a_pass and test_b_pass and test_c_pass:
        print("OVERALL RESULT: ALL TESTS PASSED")
    else:
        print("OVERALL RESULT: SOME TESTS FAILED")
        sys.exit(1)

if __name__ == "__main__":
    main()
