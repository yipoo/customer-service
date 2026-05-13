#!/usr/bin/env bash
# Free up all CS app ports before `pnpm dev`.
# Idempotent: prints what it freed (or "already free") for each port.

set -e

PORTS=(3001 3002 3003 3010 4000)

for port in "${PORTS[@]}"; do
  # -sTCP:LISTEN restricts to servers BOUND to the port, so we don't kill
  # browser tabs / other clients with a TCP connection to it.
  pids=$(lsof -ti tcp:"$port" -sTCP:LISTEN 2>/dev/null || true)
  if [ -z "$pids" ]; then
    echo "  port $port: free"
  else
    proc=$(ps -p "$(echo $pids | head -n1 | awk '{print $1}')" -o command= 2>/dev/null | head -c 80 || echo "unknown")
    echo "  port $port: killing pid(s) $pids  [$proc]"
    echo "$pids" | xargs kill -9 2>/dev/null || true
  fi
done

echo "✓ ports ready"
