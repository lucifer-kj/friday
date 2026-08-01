#!/usr/bin/env bash
set -e

echo "=== Friday Engine Swap Provisioning & Memory Tuning ==="

# Root privilege check
if [ "$EUID" -ne 0 ]; then
    echo "[ERROR] Please run this script as root or with sudo:"
    echo "        sudo bash scripts/setup_swap.sh"
    exit 1
fi

SWAP_FILE="/swapfile"
SWAP_SIZE_GB=4

# Check if swap is already active
if swapon --show 2>/dev/null | grep -q "$SWAP_FILE"; then
    echo "[INFO] Swapfile $SWAP_FILE is already active."
else
    if [ -f "$SWAP_FILE" ]; then
        echo "[INFO] $SWAP_FILE exists on disk. Ensuring permissions and enabling..."
        chmod 600 "$SWAP_FILE"
    else
        echo "[INFO] Provisioning ${SWAP_SIZE_GB}GB swapfile at $SWAP_FILE..."
        # Try fallocate first, fallback to dd if fallocate fails (e.g. on XFS/Btrfs)
        if ! fallocate -l "${SWAP_SIZE_GB}G" "$SWAP_FILE" 2>/dev/null; then
            echo "[INFO] fallocate not supported on filesystem. Falling back to dd..."
            dd if=/dev/zero of="$SWAP_FILE" bs=1M count=$((SWAP_SIZE_GB * 1024)) status=progress
        fi
        chmod 600 "$SWAP_FILE"
        mkswap "$SWAP_FILE"
    fi

    # Activate swapfile
    echo "[INFO] Activating $SWAP_FILE..."
    swapon "$SWAP_FILE" || { echo "[ERROR] Failed to enable swapfile"; exit 1; }

    # Persist in /etc/fstab if not present
    if ! grep -q "$SWAP_FILE" /etc/fstab; then
        echo "$SWAP_FILE none swap sw 0 0" >> /etc/fstab
        echo "[INFO] Appended $SWAP_FILE to /etc/fstab for boot persistence."
    fi
    echo "[SUCCESS] Swapfile $SWAP_FILE activated successfully."
fi

# Configure swappiness
CURRENT_SWAPPINESS=$(sysctl -n vm.swappiness 2>/dev/null || echo "60")
if [ "$CURRENT_SWAPPINESS" -eq 10 ]; then
    echo "[INFO] vm.swappiness is already set to 10."
else
    echo "[INFO] Setting vm.swappiness=10..."
    sysctl vm.swappiness=10
    if ! grep -q 'vm.swappiness' /etc/sysctl.conf; then
        echo 'vm.swappiness=10' >> /etc/sysctl.conf
        echo "[INFO] Appended vm.swappiness=10 to /etc/sysctl.conf for persistence."
    fi
    echo "[SUCCESS] vm.swappiness configured to 10."
fi

echo ""
echo "=== Current Memory & Swap Status ==="
swapon --show
free -h
echo "====================================="
echo "[SUCCESS] Friday Engine memory hardening completed."
