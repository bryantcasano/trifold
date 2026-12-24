# Trifold for macOS

Open the repository root in VS Code.

1. Check that backend, frontend and scripts are visible together.
2. Review the scripts before trusting this workspace. Press **Shift + Command + B** or use Terminal → Run Task → Trifold: Start. The first run needs internet access. If prompted in the terminal, confirm only the Homebrew packages you want installed.
3. The app opens at http://127.0.0.1:3000 after both services respond. API docs live at http://127.0.0.1:8000/docs. Click Add transaction, enter 185 and save. GCash should change from ₱4,500 to ₱4,315. Use only sample data. Backend reloads reset the in-memory ledger.
4. In the running task terminal, press Control + C to stop both servers.

## Prerequisites and troubleshooting

Use Node 24 with npm and Python 3.12. If Homebrew is unavailable, install any missing runtime from nodejs.org or python.org, then restart VS Code. If you use nvm and the task cannot see Node, open the integrated terminal and run nvm use followed by bash scripts/local.sh start. No Google or GitHub credentials are required for this demo.

To use breakpoints after first setup, install the recommended Microsoft Python and Python Debugger extensions, stop the regular task, and choose Run and Debug → Trifold: Debug both. If prompted, choose .venv/bin/python. Use Terminal → Run Task → Trifold: Build and verify with servers stopped to test the production build and sample transaction. Trifold: Reinstall dependencies refreshes the virtual environment packages and replaces frontend/node_modules from the lockfile. Do not run it while the app is running.
