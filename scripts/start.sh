#!/usr/bin/env bash
# Start MongoDB (if needed), the API, and the frontend for local development.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ ! -f .env ]]; then
  cp .env.example .env
  echo "Created .env from .env.example"
fi

if [[ ! -f frontend/.env.local ]]; then
  cp frontend/.env.example frontend/.env.local
  echo "Created frontend/.env.local from frontend/.env.example"
fi

if [[ ! -d backend/.venv ]]; then
  python3 -m venv backend/.venv
fi
# shellcheck disable=SC1091
source backend/.venv/bin/activate
pip install -q -r backend/requirements.txt

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
if [[ "$NODE_MAJOR" -ge 23 ]]; then
  echo "Node.js $(node -v) is too new for this frontend. Use Node.js 18-22."
  exit 1
fi

if [[ ! -d frontend/node_modules ]]; then
  (cd frontend && yarn install)
fi

mongo_ready() {
  python3 - <<'PY'
import socket
s = socket.socket()
s.settimeout(0.5)
try:
    s.connect(("127.0.0.1", 27017))
    print("yes")
except OSError:
    print("no")
finally:
    s.close()
PY
}

if [[ "$(mongo_ready)" != "yes" ]]; then
  if command -v mongod >/dev/null 2>&1; then
    mkdir -p "$ROOT/.data/mongo"
    mongod --dbpath "$ROOT/.data/mongo" --bind_ip 127.0.0.1 --port 27017 --fork --logpath "$ROOT/.data/mongod.log"
  elif command -v docker >/dev/null 2>&1; then
    docker compose up -d mongo
  else
    echo "MongoDB is not running on port 27017."
    echo "Install MongoDB, or install Docker and run: docker compose up -d mongo"
    exit 1
  fi
fi

cleanup() {
  if [[ -n "${API_PID:-}" ]]; then kill "$API_PID" 2>/dev/null || true; fi
  if [[ -n "${WEB_PID:-}" ]]; then kill "$WEB_PID" 2>/dev/null || true; fi
}
trap cleanup EXIT INT TERM

(
  cd "$ROOT/backend"
  uvicorn server:app --host 0.0.0.0 --port 8000 --reload
) &
API_PID=$!

(
  cd "$ROOT/frontend"
  BROWSER=none yarn start
) &
WEB_PID=$!

echo
echo "Frontend: http://localhost:3000"
echo "API:      http://localhost:8000"
echo "API docs: http://localhost:8000/docs"
echo "Press Ctrl+C to stop."
wait
