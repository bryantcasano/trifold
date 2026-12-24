#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export NEXT_TELEMETRY_DISABLED=1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
detect() {
  if command -v brew >/dev/null; then
    local prefix
    prefix="$(brew --prefix)"
    export PATH="$prefix/opt/node@24/bin:$prefix/opt/python@3.12/bin:$PATH"
  fi
  # VS Code tasks may run without the interactive shell's nvm setup.
  if ! node -e 'process.exit(Number(process.versions.node.split(".")[0])>=22?0:1)' 2>/dev/null || ! command -v npm >/dev/null; then
    local bin
    for bin in "${NVM_DIR:-$HOME/.nvm}"/versions/node/v24.*/bin; do
      if [[ -x "$bin/node" && -x "$bin/npm" ]]; then
        export PATH="$bin:$PATH"
      fi
    done
  fi
  export PATH="$PWD/.venv/bin:$PATH"
  py=""
  for exe in python3.12 python3.13 python3; do
    if command -v "$exe" >/dev/null && "$exe" -c 'import sys; assert sys.version_info[:2] in [(3,12),(3,13),(3,14)]' 2>/dev/null; then
      py=$exe
      break
    fi
  done
  needs=()
  if [[ -z "$py" ]]; then needs+=("python@3.12"); fi
  if ! node -e 'process.exit(Number(process.versions.node.split(".")[0])>=22?0:1)' 2>/dev/null || ! command -v npm >/dev/null; then
    needs+=("node@24")
  fi
}
detect
if (( ${#needs[@]} )); then
  echo "Missing prerequisites: ${needs[*]}"
  if ! command -v brew >/dev/null; then
    echo 'Install missing runtimes from https://nodejs.org or https://www.python.org/downloads/macos/ then reopen VS Code.'
    exit 1
  fi
  read -r -p "Install ${needs[*]} using Homebrew? [y/N] " answer
  case "$answer" in
    y|Y|yes) brew install "${needs[@]}" ;;
    *) exit 1 ;;
  esac
  detect
  if (( ${#needs[@]} )); then echo "Restart VS Code and retry."; exit 1; fi
fi
mode=${1:-start}
if [[ "$mode" = setup || ! -x .venv/bin/python || ! -x frontend/node_modules/.bin/next || ! -f .venv/trifold-ready || backend/requirements.txt -nt .venv/trifold-ready || frontend/package-lock.json -nt .venv/trifold-ready ]]; then
  "$py" -m venv .venv
  .venv/bin/python -m pip install -r backend/requirements.txt
  (cd frontend && npm ci --no-audit --no-fund)
  touch .venv/trifold-ready
fi
(cd backend && TRIFOLD_MODE=demo ../.venv/bin/python -m unittest -v)
.venv/bin/python scripts/check_login.py
case "$mode" in
  setup|test) exit 0 ;;
  start) exec .venv/bin/python scripts/serve.py ;;
  verify) (cd frontend && npm run build) && TRIFOLD_MODE=demo .venv/bin/python scripts/smoke.py ;;
  *) exit 2 ;;
esac
