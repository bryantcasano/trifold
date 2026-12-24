---
name: trifold
description: Set up, debug, change, test, or document the Trifold repository. Use for its Next.js wallet UI, FastAPI ledger, demo data, Google sign-in and Sheets adapter, and local development tasks.
---

# Trifold development

Work from the repository root. Read README.md for shipped behavior and START-HERE.md for commands. Treat docs/requirements.md as product intent and docs/Wallet-Prototype.html as a design reference. Check the implementation before claiming a feature works.

## Locate the change

- For setup, compare .python-version and .nvmrc with the actual shell and .venv/bin/python. Check scripts/local.sh and .vscode/tasks.json before suggesting installations. Prefer existing compatible runtimes. A GUI task may have a different PATH.
- For UI changes, follow frontend/AGENTS.md when present. Trace state and requests through frontend/app/page.tsx, amount entry through Amount.tsx, styling through globals.css and proxy routing through frontend/next.config.mjs.
- For ledger changes, inspect backend/main.py and backend/test_api.py. Keep PHP amounts in integer centavos, serialized as decimal strings. Preserve Asia/Manila dates. Transfers move funds between distinct wallets without category spending or a change to total funds.
- For persistence and login, inspect backend/access.py, backend/sheets.py and backend/test_sheets.py. Compare docs/schema.json with the adapter before changing the template or Google workbook layout.

## Protect state

Use synthetic data, one API worker and loopback. For local checks use TRIFOLD_MODE=demo. Keep credentials, ledger data and workbook IDs out of Git and responses. Use docs/google-local.md for explicitly requested live testing. Check the private pointer before retrying workbook creation after a timeout.

For transaction and budget writes use a fresh UUID Idempotency-Key per operation. Reuse it only for an identical retry. PATCH sends the full entry. PATCH, DELETE and restore require If-Match with the quoted current revision. Refresh stale state before applying another change.

## Verify and document

Run bash scripts/local.sh test for backend and offline login checks. For cross-stack changes run bash scripts/local.sh verify with ports 3000 and 8000 free. Avoid interrupting an active demo without accounting for unsaved state. Exercise affected UI flows separately. Distinguish simulated checks from live Google acceptance.

Update README.md for capability changes, START-HERE.md for setup changes and docs/google-local.md for login or storage changes. Keep planned scope separate from verified behavior.
