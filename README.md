# Trifold

![Trifold](brand/trifold.png)

Personal finance, in PHP and Asia/Manila. Local development snapshot 0.1.

Use synthetic data only. No authentication or durable storage is configured. The FastAPI repository resets on restart. Use one worker on loopback. Do not expose this build publicly.

## Run

Tested with Python 3.12 and Node 24. Run from the project root on Linux or macOS.

```sh
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
(cd backend && python -m unittest -v)
(cd frontend && npm ci && npm run build)
python scripts/smoke.py
```

The smoke test needs both ports free and stops the servers after the check.

Terminal 1

```sh
source .venv/bin/activate
cd backend
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Terminal 2

```sh
cd frontend
npm run dev
```

Open http://127.0.0.1:3000 and http://127.0.0.1:8000/docs. Try changing the wallet, creating a transfer and editing the entry. POST creates an entry. PATCH sends all fields with a quoted revision in If-Match. DELETE voids it. Reuse an Idempotency-Key only when retrying the identical request.

## Design and data

- docs/Wallet-Prototype.html is the approved browser prototype. Its custom keypad, gestures and full budget flows remain to be ported.
- docs/requirements.md mirrors the [Google Doc](https://docs.google.com/document/d/1oLApz27jnKkc9shHwg0vjczHh3HS6Neqkpgu7n80zz8).
- docs/Trifold-Schema.xlsx is a blank import template. Install openpyxl and run python scripts/template.py to rebuild from docs/schema.json. A trailing question mark identifies a nullable field in JSON only.
- brand contains the SVG logo and app icon with PNG previews.

## Before private use

Add Google identity and session checks, wallet creation, schema mapping for UUID account and category records, opening equity, serialized Sheets writes, persistent request records, reconciliation, backup and restore tests. The local adapter uses fixed opening amounts and named category accounts. It does not connect to Drive. Keep the database file private. Never commit financial records or keys.
