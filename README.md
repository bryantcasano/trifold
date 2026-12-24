# Trifold

![Trifold](brand/trifold.png)

Trifold tracks personal finances in Philippine pesos (PHP) using Asia/Manila time. Version 0.2 is for local evaluation with synthetic data. Run a single API worker and keep both ports on loopback.

## macOS and VS Code

Open this repository root. Press Shift + Command + B to start. [Workspace guide](START-HERE.md) covers setup and debugging. The equivalent terminal command is `bash scripts/local.sh start`. Use Node 24 and Python 3.12. Open http://127.0.0.1:3000 and http://127.0.0.1:8000/docs. Stop both servers with Control + C.

- `bash scripts/local.sh test` runs ledger tests, simulated Sheets checks and an offline Google login redirect check.
- `bash scripts/local.sh verify` adds a production build and a demo-only HTTP smoke test. Stop both servers first.
- `bash scripts/local.sh setup` reinstalls dependencies and runs tests. Stop the app first.

## Local modes

Demo is the default. Transactions and budget limits reset on API restart. [Google setup](docs/google-local.md) enables owner-only login and a separate, initially blank workbook. Google integration has simulated coverage and requires a real-account acceptance test. No production deployment or financial imports.

Try changing wallets and months, entering a transaction using the calculator, editing a monthly category limit and undoing a deletion. In All wallets, transfers have zero net effect. Category spending excludes transfers. The demo uses fixed wallet types and a limited category list.

## Development

The Next.js frontend forwards `/api/v1` to FastAPI on port 8000. Check the [active mode](http://127.0.0.1:3000/api/v1/health) before entering data. To force a temporary demo even with Google configured, run `TRIFOLD_MODE=demo bash scripts/local.sh start`.

The [repository skill](.agents/skills/trifold/SKILL.md) covers local troubleshooting, ledger rules, integration tests and documentation. In Codex, try “Use $trifold to verify the demo and explain any failing checks.”

## Design and data

- [Wallet prototype](docs/Wallet-Prototype.html) is the approved design reference. The Next.js app is a partial implementation.
- [Product requirements](docs/requirements.md) describe the planned product. The private decision log remains in Drive.
- [Trifold-Schema.xlsx](docs/Trifold-Schema.xlsx) is a blank import template. To overwrite the template from [schema.json](docs/schema.json), run `.venv/bin/python -m pip install openpyxl` followed by `.venv/bin/python scripts/template.py`. Google mode provisions its own file through the API.
- brand contains the SVG logo and app icon with PNG previews.

Before personal use, validate live Google behavior, implement opening equity and custom wallet onboarding, independent backups, reconciliation, recovery and larger-ledger performance testing. Keep credentials, workbook identifiers and all financial records outside Git.
