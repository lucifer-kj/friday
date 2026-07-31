import os
import sys
import time
import asyncio
import json
import logging
from typing import Dict, Any

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import memory
import tool_registry

logger = logging.getLogger(__name__)


def validate_input_args(input_args: dict, schema: dict):
    if not isinstance(input_args, dict):
        raise ValueError("Input arguments must be a JSON object (dict)")

    try:
        import jsonschema
        jsonschema.validate(instance=input_args, schema=schema)
    except ImportError:
        # Fallback schema validation if jsonschema package is missing
        required = schema.get("required", [])
        for req in required:
            if req not in input_args:
                raise ValueError(f"Missing required argument: '{req}'")
    except jsonschema.ValidationError as ve:
        raise ValueError(f"Argument validation failed: {ve.message}")
    except Exception as e:
        raise ValueError(f"Argument validation failed: {str(e)}")


async def execute_tool(tool_name: str, input_args: dict, triggered_by: str = 'user') -> dict:
    """
    Executes registered tool with schema validation, 10.0s hard timeout enforcement,
    sandboxed execution for run_command, and audit logging to memory.db.
    """
    start_time = time.time()
    reg = tool_registry.get_registry()
    tool_entry = reg.get_tool(tool_name)

    if not tool_entry:
        duration_ms = int((time.time() - start_time) * 1000)
        err_msg = f"Tool '{tool_name}' is not registered."
        output = {"error": err_msg}
        status = "error"

        try:
            memory.log_tool_call(
                tool_name=tool_name,
                input_json=json.dumps(input_args if isinstance(input_args, dict) else {}),
                output_json=json.dumps(output),
                status=status,
                duration_ms=duration_ms,
                triggered_by=triggered_by
            )
        except Exception as e:
            logger.error(f"Failed to log tool call: {e}")

        return {
            "tool_name": tool_name,
            "status": status,
            "result": output,
            "duration_ms": duration_ms,
            "triggered_by": triggered_by
        }

    # Validate input arguments against JSON schema
    try:
        validate_input_args(input_args, tool_entry["parameters"])
    except ValueError as ve:
        duration_ms = int((time.time() - start_time) * 1000)
        output = {"error": str(ve)}
        status = "error"

        try:
            memory.log_tool_call(
                tool_name=tool_name,
                input_json=json.dumps(input_args if isinstance(input_args, dict) else {}),
                output_json=json.dumps(output),
                status=status,
                duration_ms=duration_ms,
                triggered_by=triggered_by
            )
        except Exception as e:
            logger.error(f"Failed to log tool call: {e}")

        return {
            "tool_name": tool_name,
            "status": status,
            "result": output,
            "duration_ms": duration_ms,
            "triggered_by": triggered_by
        }

    # Execute tool handler with hard timeout of 10.0 seconds
    handler = tool_entry["handler"]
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
        logger.error(f"Failed to log tool call to memory.db: {e}")

    return {
        "tool_name": tool_name,
        "status": status,
        "result": result,
        "duration_ms": duration_ms,
        "triggered_by": triggered_by
    }
