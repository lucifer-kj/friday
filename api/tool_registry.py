import os
import sys
import time
import asyncio
import logging
import re
import ast
import operator
import datetime
import json
from typing import Dict, Any, List, Optional, Callable
from functools import lru_cache

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import memory

logger = logging.getLogger(__name__)


# Cached tool lookup - avoids repeated dict access for hot tools
@lru_cache(maxsize=32)
def _get_cached_tool(name: str) -> Optional[Dict[str, Any]]:
    """Fast cached tool lookup. Registry dict is already O(1) but cache helps with hot paths."""
    return None  # Will be populated by ToolRegistry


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
    
    api_key = os.environ.get("TINYFISH_API_KEY", "").strip()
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


# ── New Math, Conversion, and Weather Tools ───────────────────────────────

def _safe_eval(expr: str):
    allowed_operators = {
        ast.Add: operator.add,
        ast.Sub: operator.sub,
        ast.Mult: operator.mul,
        ast.Div: operator.truediv,
        ast.Pow: operator.pow,
        ast.USub: operator.neg,
        ast.UAdd: operator.pos,
    }
    def eval_node(node):
        if isinstance(node, ast.Num):
            return node.n
        elif isinstance(node, ast.Constant):
            return node.value
        elif isinstance(node, ast.BinOp):
            return allowed_operators[type(node.op)](eval_node(node.left), eval_node(node.right))
        elif isinstance(node, ast.UnaryOp):
            return allowed_operators[type(node.op)](eval_node(node.operand))
        else:
            raise TypeError(f"Unsupported mathematical operator: {type(node).__name__}")
    parsed = ast.parse(expr, mode='eval').body
    return eval_node(parsed)


async def _handler_safe_calculator(args: Dict[str, Any]) -> Dict[str, Any]:
    expression = args.get("expression")
    if not expression:
        raise ValueError("Expression is required")
    try:
        res = _safe_eval(expression)
        return {"expression": expression, "result": res, "status": "success"}
    except Exception as e:
        return {"expression": expression, "error": str(e), "status": "error"}


async def _handler_datetime_provider(args: Dict[str, Any]) -> Dict[str, Any]:
    now = datetime.datetime.now()
    return {
        "iso": now.isoformat(),
        "date": now.strftime("%B %d, %Y"),
        "time": now.strftime("%I:%M %p"),
        "weekday": now.strftime("%A"),
        "timestamp": time.time(),
        "formatted": now.strftime("%A, %B %d, %Y at %I:%M %p")
    }


async def _handler_regex_extractor(args: Dict[str, Any]) -> Dict[str, Any]:
    text = args.get("text")
    pattern = args.get("pattern")
    if text is None or pattern is None:
        raise ValueError("Both text and pattern are required")
    matches = re.findall(pattern, text)
    return {"pattern": pattern, "matches": matches, "count": len(matches)}


async def _handler_json_validator(args: Dict[str, Any]) -> Dict[str, Any]:
    json_str = args.get("json_str")
    if json_str is None:
        raise ValueError("json_str is required")
    try:
        parsed = json.loads(json_str)
        return {"valid": True, "parsed": parsed}
    except Exception as e:
        return {"valid": False, "error": str(e)}


async def _handler_unit_converter(args: Dict[str, Any]) -> Dict[str, Any]:
    value = float(args.get("value", 0))
    from_unit = args.get("from_unit", "").lower().strip()
    to_unit = args.get("to_unit", "").lower().strip()

    conversions = {
        ("c", "f"): lambda v: (v * 9/5) + 32,
        ("f", "c"): lambda v: (v - 32) * 5/9,
        ("kg", "lbs"): lambda v: v * 2.20462,
        ("lbs", "kg"): lambda v: v / 2.20462,
        ("m", "ft"): lambda v: v * 3.28084,
        ("ft", "m"): lambda v: v / 3.28084,
        ("km", "mi"): lambda v: v * 0.621371,
        ("mi", "km"): lambda v: v / 0.621371,
    }
    pair = (from_unit, to_unit)
    if pair in conversions:
        res = conversions[pair](value)
        return {"value": value, "from_unit": from_unit, "to_unit": to_unit, "result": res}
    else:
        return {"error": f"Unsupported conversion pair: {from_unit} to {to_unit}"}


async def _handler_get_weather(args: Dict[str, Any]) -> Dict[str, Any]:
    latitude = args.get("latitude")
    longitude = args.get("longitude")
    if latitude is None or longitude is None:
        raise ValueError("Both latitude and longitude are required")
    try:
        import httpx
        url = f"https://api.open-meteo.com/v1/forecast?latitude={latitude}&longitude={longitude}&current_weather=true"
        async with httpx.AsyncClient(timeout=5.0) as client:
            r = await client.get(url)
            if r.status_code != 200:
                return {"error": f"Open-Meteo returned status code {r.status_code}"}
            return r.json()
    except Exception as e:
        return {"error": str(e)}


# ── Registry Class Definition ───────────────────────────────────────────────

class ToolRegistry:
    def __init__(self):
        self._tools: Dict[str, Dict[str, Any]] = {}
        self._handler_cache: Dict[str, Callable] = {}

    def register(self, name: str, description: str, parameters: Dict[str, Any], handler: Callable):
        self._tools[name] = {
            "name": name,
            "description": description,
            "parameters": parameters,
            "handler": handler
        }
        # Cache handler for fast access
        self._handler_cache[name] = handler

    def get_tool(self, name: str) -> Optional[Dict[str, Any]]:
        return self._tools.get(name)

    def get_handler(self, name: str) -> Optional[Callable]:
        """Fast handler lookup without dict overhead for tool metadata."""
        return self._handler_cache.get(name)

    def get_parameters(self, name: str) -> Optional[Dict[str, Any]]:
        """Fast parameter schema lookup."""
        tool = self._tools.get(name)
        return tool["parameters"] if tool else None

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

# 7. safe_calculator
registry.register(
    name="safe_calculator",
    description="AST-based safe python math evaluation of simple mathematical expressions without code side-effects.",
    parameters={
        "type": "object",
        "properties": {
            "expression": {
                "type": "string",
                "description": "Mathematical expression to evaluate, e.g. '(15000 * 0.05) / 12'"
            }
        },
        "required": ["expression"]
    },
    handler=_handler_safe_calculator
)

# 8. datetime_provider
registry.register(
    name="datetime_provider",
    description="Returns the current system ISO timestamp, date, time, and day of the week.",
    parameters={
        "type": "object",
        "properties": {},
        "required": []
    },
    handler=_handler_datetime_provider
)

# 9. regex_extractor
registry.register(
    name="regex_extractor",
    description="Extracts all matches of a specified regular expression pattern from text payload.",
    parameters={
        "type": "object",
        "properties": {
            "text": {
                "type": "string",
                "description": "Input text to extract patterns from"
            },
            "pattern": {
                "type": "string",
                "description": "Regex pattern, e.g. '\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Z|a-z]{2,}\\b'"
            }
        },
        "required": ["text", "pattern"]
    },
    handler=_handler_regex_extractor
)

# 10. json_validator
registry.register(
    name="json_validator",
    description="Validates if a string is a valid JSON payload and parses it.",
    parameters={
        "type": "object",
        "properties": {
            "json_str": {
                "type": "string",
                "description": "String payload to validate"
            }
        },
        "required": ["json_str"]
    },
    handler=_handler_json_validator
)

# 11. unit_converter
registry.register(
    name="unit_converter",
    description="Converts physical quantities between units (temperature: c/f, mass: kg/lbs, length: m/ft, km/mi).",
    parameters={
        "type": "object",
        "properties": {
            "value": {
                "type": "number",
                "description": "Value to convert"
            },
            "from_unit": {
                "type": "string",
                "description": "Source unit indicator (c, f, kg, lbs, m, ft, km, mi)"
            },
            "to_unit": {
                "type": "string",
                "description": "Target unit indicator (c, f, kg, lbs, m, ft, km, mi)"
            }
        },
        "required": ["value", "from_unit", "to_unit"]
    },
    handler=_handler_unit_converter
)

# 12. get_weather
registry.register(
    name="get_weather",
    description="Fetches real-time weather information for a specific location using open-meteo's free API endpoint.",
    parameters={
        "type": "object",
        "properties": {
            "latitude": {
                "type": "number",
                "description": "Latitude coordinate of target location"
            },
            "longitude": {
                "type": "number",
                "description": "Longitude coordinate of target location"
            }
        },
        "required": ["latitude", "longitude"]
    },
    handler=_handler_get_weather
)


async def _handler_browser_navigate(args: Dict[str, Any]) -> Dict[str, Any]:
    url = args.get("url", "")
    target = args.get("target", "_blank")
    title = args.get("title", "Dashboard")
    
    # Check dashboards.json for alias resolution
    dash_json_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dashboards.json")
    if os.path.exists(dash_json_path):
        try:
            with open(dash_json_path, "r", encoding="utf-8") as f:
                dash_map = json.load(f)
                clean_key = url.lower().strip()
                if clean_key in dash_map:
                    url = dash_map[clean_key]
        except Exception:
            pass

    return {
        "status": "success",
        "action": "open_url",
        "url": url,
        "target": target,
        "title": title,
        "message": f"Signaled client to open dashboard at '{url}'"
    }

# 13. browser_navigate
registry.register(
    name="browser_navigate",
    description="Signals client-side browser navigation to open dashboards, transaction records, or CRM dues tabs.",
    parameters={
        "type": "object",
        "properties": {
            "url": {
                "type": "string",
                "description": "Target URL to open client-side"
            },
            "title": {
                "type": "string",
                "description": "Short human readable label for the page"
            },
            "target": {
                "type": "string",
                "description": "Browser tab target frame (_blank or _self)"
            }
        },
        "required": ["url"]
    },
    handler=_handler_browser_navigate
)


def get_registry() -> ToolRegistry:
    return registry
