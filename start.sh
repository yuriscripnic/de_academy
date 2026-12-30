#!/usr/bin/env bash
# Start the DE Academy backend (FastAPI) and frontend (Vite dev server) together.
set -euo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
BACKEND_HOST="${DE_BACKEND_HOST:-0.0.0.0}"
BACKEND_PORT="${DE_BACKEND_PORT:-8010}"
FRONTEND_HOST="${DE_FRONTEND_HOST:-0.0.0.0}"
FRONTEND_PORT="${DE_FRONTEND_PORT:-5180}"

detect_lan_ip() {
  local ip=""
  if command -v hostname >/dev/null 2>&1; then
    ip="$(hostname -I 2>/dev/null | tr ' ' '\n' | grep -E '^[0-9]+(\.[0-9]+){3}$' | head -n 1 || true)"
  fi
  if [[ -z "$ip" ]] && command -v ip >/dev/null 2>&1; then
    ip="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i <= NF; i++) if ($i == "src") {print $(i + 1); exit}}' || true)"
  fi
  printf '%s' "$ip"
}

if [[ ! -x "$BACKEND_DIR/.venv/bin/uvicorn" ]]; then
  echo "Backend dependencies are not installed. Run: make install" >&2
  exit 1
fi
if [[ ! -d "$FRONTEND_DIR/node_modules" ]]; then
  echo "Frontend dependencies are not installed. Run: make install" >&2
  exit 1
fi

if [[ -z "${JAVA_HOME:-}" ]] \
  && ! compgen -G "$BACKEND_DIR/.tools/jdk-*/bin/java" >/dev/null \
  && ! compgen -G "$ROOT_DIR/../study_DE_interviews/.tools/jdk-*/bin/java" >/dev/null; then
  echo "Warning: no Java 17 runtime found; PySpark questions will report JreNotFound. Run: make setup-jre" >&2
fi

BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
  local status=$?
  trap - EXIT INT TERM
  for pid in "$FRONTEND_PID" "$BACKEND_PID"; do
    if [[ -n "$pid" ]]; then
      kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
    fi
  done
  sleep 0.5
  for pid in "$FRONTEND_PID" "$BACKEND_PID"; do
    if [[ -n "$pid" ]]; then
      kill -KILL -- "-$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null || true
    fi
  done
  wait 2>/dev/null || true
  exit "$status"
}
trap cleanup EXIT INT TERM

# Job control puts each child (and its grandchildren) in its own process group
# so cleanup can terminate uvicorn's reloader and Vite's child processes together.
set -m
(
  cd "$BACKEND_DIR"
  exec .venv/bin/uvicorn app.main:app --reload --host "$BACKEND_HOST" --port "$BACKEND_PORT"
) &
BACKEND_PID=$!

(
  cd "$FRONTEND_DIR"
  exec ./node_modules/.bin/vite --host "$FRONTEND_HOST" --port "$FRONTEND_PORT" --strictPort
) &
FRONTEND_PID=$!
set +m

LAN_IP="$(detect_lan_ip)"
echo "Starting DE Academy..."
echo "  Backend:  http://${BACKEND_HOST}:${BACKEND_PORT}"
echo "  Local:    http://localhost:${FRONTEND_PORT}"
if [[ -n "$LAN_IP" ]]; then
  echo "  Network:  http://${LAN_IP}:${FRONTEND_PORT}"
fi
if [[ "$FRONTEND_HOST" == "0.0.0.0" || "$BACKEND_HOST" == "0.0.0.0" ]]; then
  echo "  Note: exposed on the local network (no authentication; use only on a trusted LAN)."
  echo "  Set DE_BACKEND_HOST=127.0.0.1 DE_FRONTEND_HOST=127.0.0.1 for localhost-only."
fi
echo "Press Ctrl+C to stop."

BACKEND_READY=0
for _ in $(seq 1 120); do
  if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
    echo "Backend exited before becoming ready." >&2
    wait "$BACKEND_PID" || true
    exit 1
  fi
  if curl -fsS "http://${BACKEND_HOST}:${BACKEND_PORT}/api/health" >/dev/null 2>&1; then
    BACKEND_READY=1
    echo "Backend ready."
    break
  fi
  sleep 0.25
done

if [[ "$BACKEND_READY" -ne 1 ]]; then
  echo "Backend did not become ready within 30 seconds." >&2
  exit 1
fi

wait -n "$BACKEND_PID" "$FRONTEND_PID"
