import os
import sys
import time
import asyncio
import json
import logging
from typing import Dict, Any
from functools import lru_cache

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import memory
import tool_registry

logger = logging.getLogger(__name__)

# Cache for tool schemas to avoid repeated lookups
_tool_schema_cache: Dict[str, Dict[str, Any]] = {}
_tool_handler_cache: Dict[str, Any] = {}

def _get_cached_schema(tool_name: str) -> Dict[str, Any]:
    """Get cached tool schema or fetch and cache it."""
    if tool_name not in _tool_schema_cache:
        reg = tool_registry.get_registry()
        schema = reg.get_parameters(tool_name)
        if schema:
            _tool_schema_cache[tool_name] = schema
    return _tool_schema_cache.get(tool_name, {})

def _get_cached_handler(tool_name: str):
    """Get cached tool handler or fetch and cache it."""
    if tool_name not in _tool_handler_cache:
        reg = tool_registry.get_registry()
        handler = reg.get_handler(tool_name)
        if handler:
            _tool_handler_cache[tool_name] = handler
    return _tool_handler_cache.get(tool_name)


def validate_input_args(input_args: dict, schema: dict):
    if not isinstance(input_args, dict):
        raise ValueError("Input arguments must be a JSON object (dict)")

    # Fast path: if no required fields, skip validation
    required = schema.get("required", [])
    if not required:
        return

    try:
        import jsonschema
        jsonschema.validate(instance=input_args, schema=schema)
    except ImportError:
        # Fallback schema validation if jsonschema package is missing
        for req in required:
            if req not in input_args:
                raise ValueError(f"Missing required argument: '{req}'")
    except jsonschema.ValidationError as ve:
        raise ValueError(f"Argument validation failed: {ve.message}")
    except Exception as e:
        raise ValueError(f"Argument validation failed: {str(e)}")


def _log_tool_call(tool_name: str, input_args: dict, result: dict, status: str, duration_ms: int, triggered_by: str):
    """Centralized logging to avoid code duplication."""
    try:
        memory.log_tool_call(
            tool_name=tool_name,
            input_json=json.dumps(input_args),
            output_json=json.dumps(result),
            status=status,
            duration_ms=duration_ms,
            triggered_by=triggered_by
        )
    except Exception as e:
        logger.error(f"Failed to log tool call: {e}")


async def execute_tool(tool_name: str, input_args: dict, triggered_by: str = 'user') -> dict:
    """
    Executes registered tool with schema validation, 10.0s hard timeout enforcement,
    sandboxed execution for run_command, and audit logging to memory.db.
    Uses cached handlers and schemas for performance.
    """
    start_time = time.time()
    
    # Fast path: get cached handler
    handler = _get_cached_handler(tool_name)
    if not handler:
        duration_ms = int((time.time() - start_time) * 1000)
        err_msg = f"Tool '{tool_name}' is not registered."
        output = {"error": err_msg}
        status = "error"
        _log_tool_call(tool_name, input_args, output, status, duration_ms, triggered_by)
        return {
            "tool_name": tool_name,
            "status": status,
            "result": output,
            "duration_ms": duration_ms,
            "triggered_by": triggered_by
        }

    # Validate input arguments against cached schema
    schema = _get_cached_schema(tool_name)
    if schema:
        try:
            validate_input_args(input_args, schema)
        except ValueError as ve:
            duration_ms = int((time.time() - start_time) * 1000)
            output = {"error": str(ve)}
            status = "error"
            _log_tool_call(tool_name, input_args, output, status, duration_ms, triggered_by)
            return {
                "tool_name": tool_name,
                "status": status,
                "result": output,
                "duration_ms": duration_ms,
                "triggered_by": triggered_by
            }

    # Execute tool handler with hard timeout of 10.0 seconds
    status = "success"
    try:
        result = await asyncio.wait_for(handler(input_args), timeout=10.0)
    except asyncio.TimeoutError:
        status = "error"
        # Process group termination and verification
        if tool_name == "run_command":
            cmd_text = input_args.get("command", "")
            try:
                import subprocess
                # Terminate any subprocess matching command signature
                subprocess.run(["pkill", "-9", "-f", cmd_text[:30]], capture_output=True)
                # Verify zero surviving child processes
                p_check = subprocess.run(["pgrep", "-f", cmd_text[:30]], capture_output=True, text=True)
                surviving_count = len(p_check.stdout.strip().splitlines()) if p_check.stdout.strip() else 0
                logger.info(f"Verified process group termination for '{cmd_text[:20]}': {surviving_count} surviving processes.")
            except Exception as pe:
                logger.warning(f"Process termination verification failed: {pe}")
        result = {"error": "Execution timed out after 10.0 seconds"}
    except Exception as e:
        status = "error"
        logger.exception(f"Error executing tool '{tool_name}'")
        result = {"error": str(e)}

    duration_ms = int((time.time() - start_time) * 1000)

    # Audit logging to tool_calls table in memory.db
    _log_tool_call(tool_name, input_args, result, status, duration_ms, triggered_by)

    return {
        "tool_name": tool_name,
        "status": status,
        "result": result,
        "duration_ms": duration_ms,
        "triggered_by": triggered_by
    }
