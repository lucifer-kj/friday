import json
import sqlite3
import urllib.request
import os

DB_PATH = os.path.expanduser("~/friday_engine/api/memory.db")
SERVER_URL = "http://127.0.0.1:8000/chat"

def post_chat(prompt):
    req = urllib.request.Request(
        SERVER_URL,
        data=json.dumps({"prompt": prompt}).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req) as resp:
        body = resp.read().decode("utf-8")
        return json.loads(body)

def run_tests():
    print("=== STARTING PHASE 2 VERIFICATION TEST SUITE ===")
    results = {}
    
    # -------------------------------------------------------------
    # Test a) Start plan-mode task
    # -------------------------------------------------------------
    print("\n--- Test a: Start plan-mode task ---")
    prompt_a = "Send an invoice email to Nabil about the dues, using my brand theme as usual"
    resp_a = post_chat(prompt_a)
    print("API Response:", json.dumps(resp_a, indent=2))
    
    task_id_a = resp_a.get("task_id")
    
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    cur.execute("SELECT id, title, status, checklist_json, current_step_id FROM tasks WHERE id = ?", (task_id_a,))
    row_a = cur.fetchone()
    conn.close()
    
    if row_a and row_a["checklist_json"]:
        checklist_db = json.loads(row_a["checklist_json"])
        print(f"DB Row found: task_id={row_a['id']}, title='{row_a['title']}', status='{row_a['status']}', checklist_json={checklist_db}")
        if task_id_a and len(checklist_db) > 0:
            results["Test a"] = "PASS"
        else:
            results["Test a"] = "FAIL (Empty checklist or missing task_id)"
    else:
        results["Test a"] = "FAIL (No DB row found for task_id)"
    
    print(f"Test a result: {results['Test a']}")

    # -------------------------------------------------------------
    # Test b) Disconnect / Simulate fresh session: status query
    # -------------------------------------------------------------
    print("\n--- Test b: Disconnect / Simulate fresh session status query ---")
    prompt_b = "Where are we on the invoice task for Nabil?"
    resp_b = post_chat(prompt_b)
    print("API Response:", json.dumps(resp_b, indent=2))
    
    checklist_b = resp_b.get("checklist") or (resp_b.get("task", {}).get("checklist") if isinstance(resp_b.get("task"), dict) else None)
    
    if checklist_b and len(checklist_b) > 0:
        results["Test b"] = "PASS"
    else:
        results["Test b"] = "FAIL (Checklist state not returned directly from DB)"
        
    print(f"Test b result: {results['Test b']}")

    # -------------------------------------------------------------
    # Test c) Advance step status server-side & query status
    # -------------------------------------------------------------
    print("\n--- Test c: Advance step status server-side & query ---")
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute("SELECT checklist_json FROM tasks WHERE id = ?", (task_id_a,))
    r = cur.fetchone()
    if r and r[0]:
        cl = json.loads(r[0])
        cl[0]["status"] = "completed"
        cl_json = json.dumps(cl)
        cur.execute("UPDATE tasks SET checklist_json = ?, current_step_id = 2, updated_at = CURRENT_TIMESTAMP WHERE id = ?", (cl_json, task_id_a))
        conn.commit()
    conn.close()
    
    prompt_c = "where are we on the invoice task?"
    resp_c = post_chat(prompt_c)
    print("API Response:", json.dumps(resp_c, indent=2))
    
    checklist_c = resp_c.get("checklist") or (resp_c.get("task", {}).get("checklist") if isinstance(resp_c.get("task"), dict) else None)
    step1_status = checklist_c[0].get("status") if checklist_c else None
    
    if step1_status == "completed":
        results["Test c"] = "PASS"
    else:
        results["Test c"] = f"FAIL (Expected step 1 status 'completed', got '{step1_status}')"
        
    print(f"Test c result: {results['Test c']}")

    print("\n=== SUMMARY OF PHASE 2 VERIFICATION ===")
    for k, v in results.items():
        print(f"{k}: {v}")

if __name__ == "__main__":
    run_tests()
