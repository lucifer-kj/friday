import os
import sys
import json
import logging
import asyncio
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import memory
import tool_executor

try:
    from croniter import croniter
except ImportError:
    croniter = None

logger = logging.getLogger("friday.scheduler")

_task: Optional[asyncio.Task] = None
_running: bool = False


def list_cron_jobs() -> List[Dict[str, Any]]:
    """Returns list of all scheduled jobs from memory.db."""
    conn = memory.get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT id, created_at, name, schedule, tool_name, input_json, enabled, last_run, next_run, run_count FROM cron_jobs ORDER BY id ASC")
        rows = cursor.fetchall()
        return [
            {
                "id": row["id"],
                "created_at": str(row["created_at"]) if row["created_at"] else None,
                "name": row["name"],
                "schedule": row["schedule"],
                "tool_name": row["tool_name"],
                "input_json": row["input_json"],
                "enabled": row["enabled"],
                "last_run": str(row["last_run"]) if row["last_run"] else None,
                "next_run": str(row["next_run"]) if row["next_run"] else None,
                "run_count": row["run_count"],
            }
            for row in rows
        ]
    finally:
        conn.close()


def create_cron_job(name: str, schedule: str, tool_name: str, input_json: Optional[Any] = None) -> Dict[str, Any]:
    """Creates a new scheduled cron job in memory.db after validating cron schedule."""
    if croniter:
        if not croniter.is_valid(schedule):
            raise ValueError(f"Invalid cron schedule format: '{schedule}'")
        now = datetime.now(timezone.utc)
        next_dt = croniter(schedule, now).get_next(datetime)
        next_run_str = next_dt.strftime("%Y-%m-%d %H:%M:%S")
    else:
        next_run_str = None

    if input_json is None:
        input_str = "{}"
    elif isinstance(input_json, (dict, list)):
        input_str = json.dumps(input_json)
    elif isinstance(input_json, str):
        input_str = input_json
    else:
        input_str = str(input_json)

    conn = memory.get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO cron_jobs (name, schedule, tool_name, input_json, enabled, last_run, next_run, run_count)
            VALUES (?, ?, ?, ?, 1, NULL, ?, 0)
        """, (name, schedule, tool_name, input_str, next_run_str))
        job_id = cursor.lastrowid
        conn.commit()

        cursor.execute("SELECT id, created_at, name, schedule, tool_name, input_json, enabled, last_run, next_run, run_count FROM cron_jobs WHERE id = ?", (job_id,))
        row = cursor.fetchone()
        return {
            "id": row["id"],
            "created_at": str(row["created_at"]) if row["created_at"] else None,
            "name": row["name"],
            "schedule": row["schedule"],
            "tool_name": row["tool_name"],
            "input_json": row["input_json"],
            "enabled": row["enabled"],
            "last_run": str(row["last_run"]) if row["last_run"] else None,
            "next_run": str(row["next_run"]) if row["next_run"] else None,
            "run_count": row["run_count"],
        }
    finally:
        conn.close()


def delete_cron_job(job_id: int) -> bool:
    """Disables/deletes a cron job from memory.db."""
    conn = memory.get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT id FROM cron_jobs WHERE id = ?", (job_id,))
        if not cursor.fetchone():
            return False
        cursor.execute("DELETE FROM cron_jobs WHERE id = ?", (job_id,))
        conn.commit()
        return True
    finally:
        conn.close()


async def run_pending_jobs():
    """
    Queries cron_jobs table in memory.db for enabled jobs due for execution,
    executes them via tool_executor, and updates next_run / last_run / run_count.
    """
    conn = memory.get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT id, name, schedule, tool_name, input_json, enabled, last_run, next_run, run_count
            FROM cron_jobs
            WHERE enabled = 1 AND (next_run IS NULL OR next_run <= CURRENT_TIMESTAMP)
        """)
        due_jobs = cursor.fetchall()
    except Exception as e:
        logger.error(f"Error querying due cron jobs: {e}")
        return
    finally:
        conn.close()

    for job in due_jobs:
        job_id = job["id"]
        tool_name = job["tool_name"]
        schedule = job["schedule"]
        raw_input = job["input_json"]

        job_args = {}
        if raw_input:
            try:
                if isinstance(raw_input, str):
                    job_args = json.loads(raw_input)
                elif isinstance(raw_input, dict):
                    job_args = raw_input
            except Exception as e:
                logger.warning(f"Cron job {job_id} failed to parse input_json '{raw_input}': {e}")

        now = datetime.now(timezone.utc)
        now_str = now.strftime("%Y-%m-%d %H:%M:%S")

        exec_success = False
        try:
            logger.info(f"Executing scheduled cron job {job_id} ('{job['name']}') tool='{tool_name}'")
            res = await tool_executor.execute_tool(tool_name, job_args, triggered_by="cron")
            exec_success = (res.get("status") == "success")
        except Exception as e:
            logger.error(f"Error executing tool for cron job {job_id}: {e}")

        next_run_str = None
        if croniter:
            try:
                next_dt = croniter(schedule, now).get_next(datetime)
                next_run_str = next_dt.strftime("%Y-%m-%d %H:%M:%S")
            except Exception as e:
                logger.error(f"Error calculating next_run for cron job {job_id} schedule '{schedule}': {e}")
        else:
            logger.warning("croniter package not available to calculate next_run")

        await asyncio.sleep(0.1)
        for attempt in range(5):
            conn = None
            alert_to_send = None
            try:
                conn = memory.get_db_connection()
                cursor = conn.cursor()
                if exec_success:
                    cursor.execute("""
                        UPDATE cron_jobs
                        SET last_run = ?, next_run = ?, run_count = run_count + 1, consecutive_failures = 0
                        WHERE id = ?
                    """, (now_str, next_run_str, job_id))
                else:
                    cursor.execute("SELECT consecutive_failures FROM cron_jobs WHERE id = ?", (job_id,))
                    row = cursor.fetchone()
                    fail_cnt = (row["consecutive_failures"] if row and "consecutive_failures" in row.keys() else 0) + 1
                    
                    if fail_cnt >= 3:
                        cursor.execute("""
                            UPDATE cron_jobs
                            SET last_run = ?, next_run = ?, run_count = run_count + 1, consecutive_failures = ?, enabled = 0
                            WHERE id = ?
                        """, (now_str, next_run_str, fail_cnt, job_id))
                        alert_to_send = f"CRON ALERT: Scheduled job '{job['name']}' (ID {job_id}) failed 3 consecutive times and has been automatically disabled."
                    else:
                        cursor.execute("""
                            UPDATE cron_jobs
                            SET last_run = ?, next_run = ?, run_count = run_count + 1, consecutive_failures = ?
                            WHERE id = ?
                        """, (now_str, next_run_str, fail_cnt, job_id))
                conn.commit()
                conn.close()
                conn = None

                if alert_to_send:
                    memory.upsert_semantic_memory(category="system_alert", content=alert_to_send, importance=5)
                    logger.warning(alert_to_send)
                break
            except Exception as e:
                if conn:
                    try:
                        conn.close()
                    except Exception:
                        pass
                if attempt == 4:
                    logger.error(f"Failed to update cron job {job_id} after execution: {e}")
                else:
                    await asyncio.sleep(0.3)


def _check_and_kill_orphaned_subprocesses():
    """Fix 5: Safety net scanning for orphaned child processes > 60s runtime."""
    try:
        import psutil
        import time
        current_proc = psutil.Process()
        for child in current_proc.children(recursive=True):
            try:
                runtime = time.time() - child.create_time()
                cmd = " ".join(child.cmdline()).lower()
                if runtime > 60 and not any(daemon in cmd for daemon in ["llama-server", "piper", "uvicorn"]):
                    logger.warning(f"Orphaned Subprocess Net: Terminating child process PID {child.pid} ('{cmd[:30]}') running for {runtime:.1f}s")
                    child.kill()
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                pass
    except Exception as e:
        logger.error(f"Error in orphaned subprocess health check: {e}")


async def _check_llama_server_health():
    """Fix 6: RSS memory (> 2.5 GB) and uptime (> 7 days) monitoring for llama-server."""
    try:
        import psutil
        import time
        for proc in psutil.process_iter(['pid', 'name', 'create_time', 'memory_info']):
            if proc.info['name'] == 'llama-server':
                rss_mb = (proc.info['memory_info'].rss if proc.info['memory_info'] else 0) / (1024 * 1024)
                uptime_days = (time.time() - proc.info['create_time']) / 86400
                
                if rss_mb > 2500 or uptime_days > 7:
                    logger.warning(f"llama-server Recycling: RSS={rss_mb:.1f}MB, Uptime={uptime_days:.2f}days. Draining and recycling...")
                    await asyncio.sleep(2.0)
                    proc.terminate()
                    logger.info("llama-server process gracefully terminated for health recycling.")
    except Exception as e:
        logger.error(f"Error in llama-server health check: {e}")


def _archive_idle_cron_jobs():
    """Fix 7: Archive / disable cron jobs enabled = 1 but idle for > 30 days."""
    conn = memory.get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE cron_jobs
            SET enabled = 0
            WHERE enabled = 1 AND run_count > 0 AND last_run < datetime('now', '-30 days')
        """)
        if cursor.rowcount > 0:
            logger.info(f"Cron Archival: Automatically disabled {cursor.rowcount} long-idle cron jobs.")
        conn.commit()
    except Exception as e:
        logger.error(f"Error archiving idle cron jobs: {e}")
    finally:
        conn.close()


async def _scheduler_loop():
    logger.info("Cron scheduler loop starting...")
    loop_count = 0
    while _running:
        try:
            await run_pending_jobs()
            _check_and_kill_orphaned_subprocesses()
            await _check_llama_server_health()
            
            # Every 120 loops (~1 hour), run log retention pruning and cron archival
            if loop_count % 120 == 0:
                _archive_idle_cron_jobs()
                memory.prune_and_archive_old_logs(days=90)
                
            loop_count += 1
        except Exception as e:
            logger.error(f"Unhandled exception in cron scheduler loop: {e}")
        
        try:
            await asyncio.sleep(30)
        except asyncio.CancelledError:
            break
    logger.info("Cron scheduler loop exited.")


def start():
    global _task, _running
    if _running:
        logger.warning("Cron scheduler is already running.")
        return
    _running = True
    _task = asyncio.create_task(_scheduler_loop())
    logger.info("Cron scheduler background task started.")


async def stop():
    global _task, _running
    if not _running:
        return
    logger.info("Stopping cron scheduler...")
    _running = False
    if _task:
        _task.cancel()
        try:
            await _task
        except asyncio.CancelledError:
            pass
        _task = None
    logger.info("Cron scheduler stopped cleanly.")
