# Run Trifold locally on macOS

Open the repository root in VS Code. Use Python 3.12 and Node 24 with npm, as specified in [.python-version](.python-version) and [.nvmrc](.nvmrc). Demo mode needs no account or credentials. Use sample data only.

## Start the demo

From the repository root, run the following command. The first run downloads dependencies into `.venv` and `frontend/node_modules`, then runs the tests and starts both servers.

```sh
TRIFOLD_MODE=demo bash scripts/local.sh start
```

Alternatively, press **Shift + Command + B** to run **Trifold: Start**. The VS Code task honors your environment and `backend/.env`. It defaults to demo when neither sets a mode. See [Google setup](docs/google-local.md) for owner sign-in.

1. Open [Trifold](http://127.0.0.1:3000). Check [health](http://127.0.0.1:3000/api/v1/health) for `{"mode":"demo"}` before trying sample entries.
2. On a fresh demo, select GCash and choose **Add transaction**. Save a ₱185 expense under Food & Dining. The balance should fall from ₱4,500 to ₱4,315. Check the entry under Transactions for its month.
3. Press **Control + C** in the running terminal to stop both servers. API reloads and restarts clear demo transactions and budgets.

## Tests and debugging

| Command | VS Code task | What it checks |
| --- | --- | --- |
| `bash scripts/local.sh test` | Trifold: API tests | Demo ledger, simulated Sheets and offline Google login redirect |
| `bash scripts/local.sh verify` | Trifold: Build and verify | Same tests plus a production build and a temporary demo transaction through Next.js |
| `bash scripts/local.sh setup` | Trifold: Reinstall dependencies | Reinstalls dependencies and runs the tests without starting the app |

Stop the servers before setup or verify. Verification needs ports 3000 and 8000 free. Any mode can refresh dependencies when the setup marker is missing or a dependency file has changed.

For breakpoints, install the recommended VS Code extensions, run setup, then select **Run and Debug → Trifold: Debug both**. Choose `.venv/bin/python` if prompted. The [API docs](http://127.0.0.1:8000/docs) run on the backend port.

## If setup reports missing prerequisites

Check the versions in a new terminal. If you use nvm, run `nvm install` and `nvm use` from the repository root to select the version in `.nvmrc`.

```sh
python3.12 --version
node --version
npm --version
```

If Python is missing, install Python 3.12 for your user and ensure its executable directory is on PATH. If an existing virtual environment is active, run `deactivate` before diagnosing shell defaults. The launcher manages its own environment.

VS Code tasks can inherit a different PATH from your terminal. If the terminal sees the correct versions, run setup there first, then retry the task. If Homebrew reports unwritable directories, decline the install prompt and check the runtime paths before changing any system permissions.
