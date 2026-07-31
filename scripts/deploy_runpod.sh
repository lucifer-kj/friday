#!/usr/bin/env bash
set -e

echo "=== Starting RunPod (Ubuntu 24.04 LTS) Deployment for Friday Engine ==="

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
TARGET_DIR="$HOME/friday_engine"

SUDO=""
if [ "$(id -u)" -ne 0 ]; then
    if command -v sudo >/dev/null 2>&1; then
        SUDO="sudo"
    fi
fi

# 1. Install dependencies
echo "[1/5] Installing system dependencies..."
export DEBIAN_FRONTEND=noninteractive

if ! command -v tailscale >/dev/null 2>&1; then
    curl -fsSL https://tailscale.com/install.sh | sh || true
fi

$SUDO apt-get update && $SUDO apt-get install -y build-essential g++ make python3-pip python3-venv ffmpeg curl git tailscale || true

# 2. Tailscale setup
echo "[2/5] Setting up Tailscale..."
if [ -n "$TAILSCALE_AUTHKEY" ]; then
    echo "Tailscale authkey detected. Connecting to Tailscale network..."
    $SUDO tailscale up --authkey="$TAILSCALE_AUTHKEY" --accept-routes --hostname=friday-engine || true
else
    echo "WARNING: TAILSCALE_AUTHKEY environment variable is not set."
    echo "Please run 'tailscale up' manually to authenticate this node."
fi

echo "Configuring Tailscale serve on port 8000..."
$SUDO tailscale serve --bg 8000 || $SUDO tailscale serve --bg http://127.0.0.1:8000 / || true

# 3. Setup Python venv in ~/friday_engine/venv and install requirements
echo "[3/5] Setting up Python virtual environment..."
mkdir -p "$TARGET_DIR"

if [ "$PROJECT_DIR" != "$TARGET_DIR" ]; then
    echo "Syncing repository files to $TARGET_DIR..."
    cp -r "$PROJECT_DIR"/* "$TARGET_DIR/" 2>/dev/null || true
fi

VENV_DIR="$TARGET_DIR/venv"
if [ ! -d "$VENV_DIR" ]; then
    python3 -m venv "$VENV_DIR"
fi

"$VENV_DIR/bin/pip" install --upgrade pip
if [ -f "$TARGET_DIR/api/requirements.txt" ]; then
    "$VENV_DIR/bin/pip" install -r "$TARGET_DIR/api/requirements.txt"
fi

echo "Installing websockets dependency into venv..."
"$VENV_DIR/bin/pip" install websockets || true

# 4. Rebuild C++ Core
echo "[4/5] Rebuilding C++ core..."
cd "$TARGET_DIR/core"
make clean || true
make

# 5. Service launcher / background process setup
echo "[5/5] Configuring service launcher..."
chmod +x "$TARGET_DIR/scripts/boot.sh"

SERVICE_FILE="/etc/systemd/system/friday-engine.service"
CAN_SYSTEMD=false

if command -v systemctl >/dev/null 2>&1 && [ -d "/etc/systemd/system" ]; then
    if [ "$(id -u)" -eq 0 ] || command -v sudo >/dev/null 2>&1; then
        CAN_SYSTEMD=true
    fi
fi

if [ "$CAN_SYSTEMD" = true ]; then
    echo "Writing systemd service file..."
    cat <<EOF | $SUDO tee "$SERVICE_FILE" > /dev/null
[Unit]
Description=Friday Engine Service
After=network.target tailscaled.service

[Service]
Type=simple
User=$(whoami)
WorkingDirectory=$TARGET_DIR
ExecStart=$TARGET_DIR/scripts/boot.sh
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

    $SUDO systemctl daemon-reload || true
    $SUDO systemctl enable friday-engine || true
    echo "Starting friday-engine service..."
    $SUDO systemctl restart friday-engine || CAN_SYSTEMD=false
fi

if [ "$CAN_SYSTEMD" = false ]; then
    echo "Systemd service bypass/fallback. Starting boot.sh in background..."
    pkill -f boot.sh || true
    pkill -f uvicorn || true
    sleep 1
    nohup "$TARGET_DIR/scripts/boot.sh" > "$TARGET_DIR/boot.log" 2>&1 &
    echo "Friday Engine started in background. Logs available at $TARGET_DIR/boot.log"
fi

echo "=== RunPod Deployment Complete! ==="
