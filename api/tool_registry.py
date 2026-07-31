import os
import sys
import time
import asyncio
import logging
import re
from typing import Dict, Any, List, Optional, Callable

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import memory

logger = logging.getLogger(__name__)


# ── Tool Handler Functions ──────────────────────────────────────────────────

async def _handler_system_status(args: Dict[str, Any]) -> Dict[str, Any]:
    ram_info = {"total_mb": None, "available_mb": None, "used_mb": None, "percent": None}
    cpu_percent = None
    disk_info = {"total_gb": None, "free_gb": None, "used_gb": None, "percent": None}
    top_processes = []
    
    try:
        import psutil
        vm = psutil.virtual_memory()
        ram_info = {
            "total_mb": round(vm.total / (1024 * 1024), 2),
            "available_mb": round(vm.available / (1024 * 1024), 2),
            "used_mb": round(vm.used / (1024 * 1024), 2),
            "percent": vm.percent,
        }
        cpu_percent = psutil.cpu_percent(interval=0.1)
        
        # Storage / Disk Usage
        disk = psutil.disk_usage('/')
        disk_info = {
            "total_gb": round(disk.total / (1024 ** 3), 2),
            "free_gb": round(disk.free / (1024 ** 3), 2),
            "used_gb": round(disk.used / (1024 ** 3), 2),
            "percent": disk.percent
        }
        
        # Top 5 Active Processes by Memory Usage
        procs = []
        for p in psutil.process_iter(['pid', 'name', 'cpu_percent', 'memory_info']):
            try:
                p_info = p.info
                mem_mb = round((p_info['memory_info'].rss if p_info['memory_info'] else 0) / (1024 * 1024), 2)
                procs.append({
                    "pid": p_info['pid'],
                    "name": p_info['name'],
                    "cpu_percent": p_info['cpu_percent'],
                    "ram_mb": mem_mb
                })
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                pass
        top_processes = sorted(procs, key=lambda x: x['ram_mb'], reverse=True)[:5]
        
    except Exception as e:
        logger.warning(f"psutil failed in system_status handler: {e}")

    uptime_seconds = None
    try:
        import psutil
        uptime_seconds = round(time.time() - psutil.boot_time(), 2)
    except Exception:
        try:
            with open("/proc/uptime", "r") as f:
                uptime_seconds = float(f.readline().split()[0])
        except Exception:
            pass

    # Fetch Scheduled Cron Jobs from SQLite
    cron_jobs = []
    try:
        conn = memory.get_db_connection()
        c = conn.cursor()
        c.execute("SELECT id, name, schedule, tool_name, enabled, last_run, next_run, run_count FROM cron_jobs WHERE enabled = 1")
        rows = c.fetchall()
        conn.close()
        cron_jobs = [
            {
                "id": r["id"],
                "name": r["name"],
                "schedule": r["schedule"],
                "tool_name": r["tool_name"],
                "last_run": str(r["last_run"]) if r["last_run"] else None,
                "next_run": str(r["next_run"]) if r["next_run"] else None,
                "run_count": r["run_count"]
            }
            for r in rows
        ]
    except Exception as e:
        logger.warning(f"Failed to fetch cron jobs: {e}")

    llama_status = "offline"
    try:
        import httpx
        async with httpx.AsyncClient(timeout=2.0) as client:
            r = await client.get("http://127.0.0.1:8080/health")
            if r.status_code == 200:
                llama_status = "online"
    except Exception:
        pass

    return {
        "ram": ram_info,
        "storage": disk_info,
        "cpu_percent": cpu_percent,
        "uptime_seconds": uptime_seconds,
        "active_processes": top_processes,
        "scheduled_cron_jobs": cron_jobs,
        "model_status": {
            "llama_server": llama_status,
            "fastembed": "loaded" if getattr(memory, "_model", None) is not None else "ready"
        }
    }


async def _handler_list_tasks(args: Dict[str, Any]) -> Dict[str, Any]:
    status_filter = args.get("status", "pending")
    if status_filter == "pending":
        tasks = memory.get_active_tasks()
    else:
        conn = memory.get_db_connection()
        cursor = conn.cursor()
        if status_filter == "all":
            cursor.execute("SELECT id, created_at, updated_at, title, description, status, priority, due_date, completed_at FROM tasks ORDER BY id DESC")
        else:
            cursor.execute("SELECT id, created_at, updated_at, title, description, status, priority, due_date, completed_at FROM tasks WHERE status = ? ORDER BY id DESC", (status_filter,))
        rows = cursor.fetchall()
        conn.close()
        tasks = [
            {
                "id": r["id"],
                "created_at": str(r["created_at"]),
                "updated_at": str(r["updated_at"]) if r["updated_at"] else None,
                "title": r["title"],
                "description": r["description"],
                "status": r["status"],
                "priority": r["priority"],
                "due_date": r["due_date"],
                "completed_at": str(r["completed_at"]) if r["completed_at"] else None
            }
            for r in rows
        ]
    return {"tasks": tasks, "count": len(tasks)}


async def _handler_create_task(args: Dict[str, Any]) -> Dict[str, Any]:
    title = args.get("title")
    if not title:
        raise ValueError("Task title is required")
    priority = int(args.get("priority", 1))
    due_date = args.get("due_date")
    description = args.get("description")

    task_id = memory.add_task(title=title, description=description, priority=priority, due_date=due_date)
    return {
        "task_id": task_id,
        "title": title,
        "priority": priority,
        "due_date": due_date,
        "status": "pending"
    }


async def _handler_search_memory(args: Dict[str, Any]) -> Dict[str, Any]:
    query = args.get("query")
    if not query:
        raise ValueError("Search query is required")
    limit = int(args.get("limit", 5))
    results = memory.hybrid_search(query_text=query, limit=limit)
    return {
        "query": query,
        "results": results,
        "count": len(results)
    }


async def _handler_run_command(args: Dict[str, Any]) -> Dict[str, Any]:
    command = args.get("command")
    if not command:
        raise ValueError("Command is required")

    # Defense-in-Depth: Reject commands that attempt backgrounding or detachment
    if re.search(r'(\bnohup\b|\bdisown\b|\bsetsid\b|\bcoproc\b|&\s*$|&\s*;|\(\s*.*&\s*\))', command, re.IGNORECASE):
        raise ValueError("Backgrounding or detached process execution ('nohup', '&', 'disown', 'setsid') is strictly prohibited in sandboxed tool execution.")

    def set_sandbox_limits():
        try:
            import os
            import resource
            os.setsid()
            mem_limit = 256 * 1024 * 1024  # 256 MB memory cap
            resource.setrlimit(resource.RLIMIT_AS, (mem_limit, mem_limit))
        except Exception:
            pass

    preexec = set_sandbox_limits if os.name != 'nt' else None

    process = await asyncio.create_subprocess_shell(
        command,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        preexec_fn=preexec
    )

    try:
        stdout_bytes, stderr_bytes = await process.communicate()
        return {
            "stdout": stdout_bytes.decode("utf-8", errors="replace"),
            "stderr": stderr_bytes.decode("utf-8", errors="replace"),
            "returncode": process.returncode
        }
    except asyncio.CancelledError:
        try:
            import signal
            os.killpg(os.getpgid(process.pid), signal.SIGKILL)
        except Exception:
            try:
                process.kill()
            except Exception:
                pass
        raise


async def _handler_web_search(args: Dict[str, Any]) -> Dict[str, Any]:
    query = args.get("query")
    if not query:
        raise ValueError("Search query is required")
    
    api_key = os.environ.get("TINYFISH_API_KEY", "sk-tinyfish-K2We_mN1Xp5C_wTuCnS8nh9VvQ08097-")
    if not api_key:
        raise ValueError("TINYFISH_API_KEY is not set.")

    headers = {"X-API-Key": api_key}
    
    try:
        import httpx
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get("https://api.search.tinyfish.ai", params={"query": query}, headers=headers)
            if r.status_code != 200:
                return {"query": query, "error": f"TinyFish search API returned status {r.status_code}", "results": []}
            
            data = r.json()
            results = data.get("results", [])
            formatted = [
                {
                    "position": res.get("position"),
                    "title": res.get("title", ""),
                    "snippet": res.get("snippet", ""),
                    "url": res.get("url", ""),
                    "site_name": res.get("site_name", "")
                }
                for res in results[:5]
            ]
            return {
                "query": query,
                "count": len(formatted),
                "results": formatted
            }
    except Exception as e:
        logger.error(f"Web search error: {e}")
        return {"query": query, "error": str(e), "results": []}


# ── Registry Class Definition ───────────────────────────────────────────────

class ToolRegistry:
    def __init__(self):
        self._tools: Dict[str, Dict[str, Any]] = {}

    def register(self, name: str, description: str, parameters: Dict[str, Any], handler: Callable):
        self._tools[name] = {
            "name": name,
            "description": description,
            "parameters": parameters,
            "handler": handler
        }

    def get_tool(self, name: str) -> Optional[Dict[str, Any]]:
        return self._tools.get(name)

    def list_tools(self) -> List[Dict[str, Any]]:
        return [
            {
                "name": t["name"],
                "description": t["description"],
                "parameters": t["parameters"]
            }
            for t in self._tools.values()
        ]


registry = ToolRegistry()

# 1. system_status
registry.register(
    name="system_status",
    description="Returns RAM, storage/disk, CPU percent, uptime, top active processes, scheduled cron jobs, and model status.",
    parameters={
        "type": "object",
        "properties": {},
        "required": []
    },
    handler=_handler_system_status
)

# 2. list_tasks
registry.register(
    name="list_tasks",
    description="Queries tasks table from memory.db.",
    parameters={
        "type": "object",
        "properties": {
            "status": {
                "type": "string",
                "description": "Filter tasks by status ('pending', 'completed', or 'all')"
            }
        },
        "required": []
    },
    handler=_handler_list_tasks
)

# 3. create_task
registry.register(
    name="create_task",
    description="Creates a task in tasks table.",
    parameters={
        "type": "object",
        "properties": {
            "title": {
                "type": "string",
                "description": "Title of the task"
            },
            "priority": {
                "type": "integer",
                "description": "Priority level (default 1)"
            },
            "due_date": {
                "type": "string",
                "description": "Optional due date string"
            },
            "description": {
                "type": "string",
                "description": "Optional task description"
            }
        },
        "required": ["title"]
    },
    handler=_handler_create_task
)

# 4. search_memory
registry.register(
    name="search_memory",
    description="Searches notes via memory.hybrid_search(query).",
    parameters={
        "type": "object",
        "properties": {
            "query": {
                "type": "string",
                "description": "Search query for memory notes"
            },
            "limit": {
                "type": "integer",
                "description": "Maximum number of results to return (default 5)"
            }
        },
        "required": ["query"]
    },
    handler=_handler_search_memory
)

# 5. run_command
registry.register(
    name="run_command",
    description="Executes a shell command in a fresh non-persistent subprocess.",
    parameters={
        "type": "object",
        "properties": {
            "command": {
                "type": "string",
                "description": "Shell command to execute"
            }
        },
        "required": ["command"]
    },
    handler=_handler_run_command
)

# 6. web_search
registry.register(
    name="web_search",
    description="Performs a live web search using TinyFish API for real-time information, news, current events, tech docs, or external facts.",
    parameters={
        "type": "object",
        "properties": {
            "query": {
                "type": "string",
                "description": "The search query string to look up on the web"
            }
        },
        "required": ["query"]
    },
    handler=_handler_web_search
)


def get_registry() -> ToolRegistry:
    return registry
