#!/usr/bin/env bash
set -e

# Graceful shutdown: forward signals to child processes
trap 'echo "Shutting down..."; kill $(jobs -p) 2>/dev/null; wait' SIGTERM SIGINT

# Kill any existing llama-server or uvicorn processes holding RAM/ports
echo "Terminating any existing llama-server or uvicorn processes..."
pkill -15 -f llama-server 2>/dev/null || true
pkill -15 -f uvicorn 2>/dev/null || true
sleep 1
# Force kill if they didn't stop gracefully
pkill -9 -f llama-server 2>/dev/null || true
pkill -9 -f uvicorn 2>/dev/null || true
fuser -k 8000/tcp 2>/dev/null || true
fuser -k 8080/tcp 2>/dev/null || true
sleep 1

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

# Load environment variables from .env
if [ -f "$ROOT_DIR/.env" ]; then
    echo "Loading environment from .env..."
    set -a
    source "$ROOT_DIR/.env"
    set +a
fi

# Configure from environment with defaults
PORT="${PORT:-8000}"
LLAMA_PORT="${LLAMA_PORT:-8080}"

# Activate Python virtual environment
if [ -f "$HOME/friday_engine/venv/bin/activate" ]; then
    echo "Activating Python virtual environment from ~/friday_engine/venv..."
    source "$HOME/friday_engine/venv/bin/activate"
elif [ -f "$ROOT_DIR/venv/bin/activate" ]; then
    echo "Activating Python virtual environment from $ROOT_DIR/venv..."
    source "$ROOT_DIR/venv/bin/activate"
fi

# Start uvicorn server (which dynamically manages llama-server startup/shutdown)
cd "$ROOT_DIR"
echo "Checking system memory & swap status..."
free -h || true

echo "Starting Friday Engine on 0.0.0.0:${PORT}..."

if [ -f "$HOME/friday_engine/venv/bin/uvicorn" ]; then
    exec "$HOME/friday_engine/venv/bin/uvicorn" api.main:app --host 0.0.0.0 --port "$PORT"
elif [ -f "$ROOT_DIR/venv/bin/uvicorn" ]; then
    exec "$ROOT_DIR/venv/bin/uvicorn" api.main:app --host 0.0.0.0 --port "$PORT"
else
    exec uvicorn api.main:app --host 0.0.0.0 --port "$PORT"
fi
