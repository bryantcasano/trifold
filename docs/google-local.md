# Owner sign-in and Sheets acceptance test

Use synthetic values only. Demo mode requires no Google setup. This integration uses a local web OAuth client and user consent, with no service-account key or long-lived refresh token.

1. In [Google Cloud Console](https://console.cloud.google.com/), select a development project and enable the Google Sheets API. Configure Google Auth Platform branding and audience. For an external app in testing, list your own Google account as a test user. Configure openid, email and https://www.googleapis.com/auth/drive.file under Data Access.
2. Create a **Web application** OAuth client. Register exactly `http://127.0.0.1:8000/auth/callback` as its authorized redirect URI. The app starts at `http://127.0.0.1:3000`. Use 127.0.0.1 consistently for both ports.
3. In VS Code, create **backend/.env** locally. Use the following keys with the values from your own project. Never paste credentials into an issue, a chat or a frontend variable.

```dotenv
TRIFOLD_MODE=google
TRIFOLD_OWNER_EMAIL=your-verified-email
GOOGLE_CLIENT_ID=your-web-client-id
GOOGLE_CLIENT_SECRET=your-web-client-secret
```

4. Run `chmod 600 backend/.env` and verify `git check-ignore backend/.env` reports that path. Restart with **Trifold: Start** or `bash scripts/local.sh start`. An exported `TRIFOLD_MODE` overrides the file. Check [health](http://127.0.0.1:3000/api/v1/health) for `{"mode":"google"}` before signing in. Sign in with the configured account. Only the verified allowlisted email may proceed. Authlib handles the authorization code, PKCE, state and ID token verification. The API keeps one short-lived owner session in memory. Sign in again after restart or expiry. Sign out from Account to invalidate the local session.
5. On the first run only, choose **Create blank workbook**. It creates Trifold - Database under that Google account with 17 tabs and five zero-balance wallets. Verify Restricted sharing in Drive. No sample transactions are copied. Do not edit, rename, sort, share or delete ledger tabs. No Sheets access goes through the frontend.
6. Add a synthetic ₱100 income, ₱20 expense and ₱10 transfer from GCash to Bank. Expect ₱70 and ₱10, net ₱80 and spending ₱20. Save a budget. Restart, authenticate again, check persistence, void the expense and undo it. Check that a different account is rejected. Keep real data out until these checks and backup/restore testing pass.
7. To return to the demo, change TRIFOLD_MODE to demo and restart. This does not delete a Google file. To withdraw consent, remove the app from Google account connections.

## What the automated checks cover

From the repository root, `bash scripts/local.sh test` uses a simulated Sheets service and checks the login redirect offline. The [build and smoke test](../START-HERE.md#tests-and-debugging) forces demo mode. Neither verifies consent, live workbook creation or persistence across Google sessions. Use the steps above for those checks.

## Storage and recovery

A local pointer at `~/.config/trifold/<owner UUID>.sheet` stores only the spreadsheet ID. Keep it private and reuse the same Google project. On a new machine restore that pointer before creating another file. If creation times out, the empty pointer blocks duplicate creation. Inspect Drive first. If the workbook exists, put its ID in the pointer. Otherwise move the empty pointer aside and restart. Never overwrite an existing ledger.

Each write sends normalized rows, audit information and a replay record in Settings in one batch. A unique named range per version guards against stale concurrent writes. This early adapter rereads and reconstructs the ledger for each request. Use one writer. It checks consistency, not protection against coordinated malicious edits. A timeout or integrity mismatch requires reloading and verifying the last operation before retrying. Do not use this build for long-term storage.

The development callback uses loopback HTTP and a host-only HttpOnly SameSite cookie. Do not expose the servers or run them behind a public tunnel. No production hosting is configured.

[Google OAuth web flow](https://developers.google.com/identity/protocols/oauth2/web-server) • [File access scopes](https://developers.google.com/workspace/sheets/api/scopes) • [Batch updates](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/batchUpdate)
