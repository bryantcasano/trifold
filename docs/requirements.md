# Trifold

Personal finance   /   Requirements and architecture   /   v1.0

> This document describes the target product. See the [current feature summary](../README.md) and [local testing guide](../START-HERE.md) for what you can run today.

## 1. Product decision

Trifold is a single-user personal finance app for the Philippines. Open Transactions on the selected wallet, with month tabs, a compact balance summary and entries grouped by day. Home answers how much is available, where money went and what is due next.

Approved architecture — Next.js and TypeScript in the browser, Python and FastAPI on the server, and a private Google Sheets ledger at launch. Keep accounting rules independent of storage so PostgreSQL can take over later. Preserve a separate, read-only summary for future Jupiter analysis.

Defaults for review — PHP, Asia/Manila, calendar months, Google Sign-In restricted to one identity, manual entry and CSV imports. All examples are synthetic. This document specifies future work. It grants no access to financial records and enables no alerts.

### Scope by release

Launch — Wallets, transactions, categories, credit card balances, search, budgets, bills, recurring entries, reconciliation, reporting, import, export, audit and recovery.

Phase 2 — Savings goals, loans, installments, card statements, events, custom budget periods and authorized Jupiter summaries and alerts.

Later options — Multi-currency travel, household sharing, receipt recognition, offline writes and bank connectivity require separate design reviews. Never collect banking passwords, OTPs, PINs, CVVs or full card numbers.

### Functional reference

Money Lover documents wallets, categories, transaction history, transfers with fees, credit, balance adjustments, budgets, savings, loans, recurring bills and reports. Its web store lists one free cash wallet, limited planning items and up to five synced devices. Premium includes web access and CSV export. The Philippine listing describes Sheets export and a separate Linked Wallet subscription.

This product uses original screens and has no subscription limits. Split allocations, linked refunds, revision history, duplicate detection and Jupiter rules are design proposals. Exact paid-feature parity is unverified.

## 2. User workflows and launch requirements

### FR-01 to FR-03   Onboarding, wallets and entry

Sign in, confirm currency and timezone, create wallets with opening dates and balances, review categories, optionally import history, then open Home. Prevent double counting by defining a cutoff between opening balances and imported history.

Support cash, bank, e-wallet, savings and credit card accounts. Each has a name, type, icon, color, currency, status and net-worth inclusion flag. Archive accounts that have history. Preserve all historical references.

Quick entry defaults to today and the recent wallet. Choose expense, income or transfer, enter a positive amount and confirm the applicable category or destination. Merchant, notes, tags and time are optional. Allow splits, fees and linked refunds in expanded details. Show pending, saved and failed states distinctly.

### FR-04 to FR-06   Categories, credit and budgets

Allow custom income and expense categories, one subcategory level, tags, archiving and confirmed merges. Seed food, groceries, transport, utilities, housing, health, shopping, subscriptions, fees, salary, interest and other income.

Show card limit, outstanding debt, available credit, statement date, manually entered statement balance, due date and payments. Record purchases when incurred. Treat repayments as transfers and interest as expense. Preserve card overpayments as credits.

Support overall, category and optional wallet budgets. Display limit, net spending, remaining amount and percentage. Warn in-app at 80% and 100%. Reset monthly and retain history. Count eligible expense allocations less refunds. Exclude transfers, principal, openings and adjustments.

### FR-07   Recurrence and bills

Support daily, weekly, fortnightly, monthly, quarterly, annual and custom intervals. Store amount, wallet, category, anchor date, optional end date, lead time and posting mode. Require confirmation by default. Automatic posting is opt-in.

Track upcoming, overdue, paid, skipped and cancelled occurrences. Pause or resume rules. Apply schedule edits prospectively. Use a unique rule and local due date pair. Recover missed occurrences once after downtime. Clamp a 31st anchor to February’s end and return to March 31. Use February 28 for annual leap-day rules in ordinary years.

### FR-08 and FR-09   Phase 2 goals and debt

Track targets, deadlines, withdrawals, contributions and required monthly savings. A virtual goal earmarks existing funds without adding assets. Moving savings between wallets is a transfer.

For borrowing and lending, capture an alias, due date, principal, interest, fees, partial payments and settlement. Principal changes assets or liabilities. Record interest separately. Add statement snapshots and installment schedules before calculating detailed card obligations.

### FR-10 to FR-12   History, reporting and reconciliation

Search by date, wallet, category, amount, merchant, type, tag, notes, source and reconciliation state. Show running balances and daily totals. Open a transaction to review revisions, edit, void or restore.

Show assets, liabilities, liquid funds, net worth, income, expenses, budget use, recent entries and upcoming bills. Reports cover spending by category and merchant, daily trends, income versus expenses, net worth and credit usage. Drill into transactions. Compare equivalent month-to-date periods, full months, 7/30/90 days, year-to-date and custom dates.

Compare calculated and actual balances as of a date. For ₱24,850 recorded and ₱24,500 actual, show a −₱350 discrepancy. Review missing or duplicate entries before creating a reasoned adjustment. Flag prior reconciliations affected by backdated changes.

### FR-13 and FR-14   Portability and preferences

Map CSV columns, dates, amounts and wallets. Validate and preview before confirmation. Deduplicate by reliable source ID within source and wallet. Otherwise flag matching wallet, date, amount, type and merchant fingerprints for review. Permit genuine repeats. Track each import batch and allow audited reversal. Validate Money Lover compatibility against a sample before promising support.

Export transactions, balances, categories and budgets to spreadsheet-safe CSV. Preserve exact original text and IDs in versioned JSON. Settings cover default wallet, reporting period, theme, hidden balances, sessions, integrations, notification preferences, backups and confirmed account deletion.

## 3. Interface and accessibility

Galaxy navigation — Home, Activity, Add, Budgets and More. Keep amount and Save reachable on the quick-entry screen. Use a numeric keypad, recent categories and expandable details. Target under ten seconds for a familiar expense.

Desktop — Persistent sidebar, dashboard totals, trend charts, upcoming bills and a searchable table with an edit drawer. Preserve filters after edits. Provide keyboard navigation, visible focus, chart text alternatives, 44 px primary touch targets and layouts from 360 px. Target WCAG 2.2 AA. Show empty, loading, offline and error states.

## 4. Ledger contract

Parse decimal input with Python Decimal. Reject more than two PHP decimal places. Represent ₱185.50 as 18550 centavos. Use signed integer strings in JSON and Sheets, integers in Python and BIGINT in PostgreSQL. Never compute official totals with binary floating point.

Each posted revision contains two or more nonzero postings summing to zero in one currency. Assets and expenses increase with positive postings. Income and liabilities increase with negative postings. Use dedicated opening equity and adjustment accounts. Derive balances from current posted revisions only.

Net worth equals assets less outstanding liabilities. Net income equals income less net expenses. Report cash movement separately because borrowing, card purchases and principal payments affect cash differently.

### Worked examples

Salary — Bank +₱50,000 and salary income −₱50,000. Transfer — Bank −₱2,015, GCash +₱2,000 and fees +₱15. Lunch — GCash −₱185 and food +₱185. Starting from zero, bank ends at ₱47,985 and GCash at ₱1,815. Expenses total ₱200 and net worth is ₱49,800.

Split — Debit one wallet ₱2,500 and allocate ₱1,800 to groceries, ₱500 to household and ₱200 to personal care. Reject mismatched totals. A ₱500 grocery refund credits the receiving wallet and reduces grocery spending in the receipt period. Cap cumulative refunds at the refundable allocation and preserve the original purchase.

Card — A ₱1,000 purchase raises debt and expense by ₱1,000. A ₱1,000 bank payment reduces bank funds and debt equally with zero further expense.

### Dates and history

Use local effective dates, optional occurrence timestamps and UTC audit timestamps. Reports include the start and exclude the next period’s start. Planned items never affect posted balances. Stable UUIDs identify transactions. Each change, void or restore adds a revision with actor and time. Reject stale revisions and conflicting reuse of a request key.

## 5. Architecture and API

Galaxy or desktop → Next.js App Router → same-origin HTTPS → FastAPI → domain services → repository → private Google Sheets

Later → PostgreSQL transaction and outbox → summary publisher → private analytics file → authorized read-only Jupiter connection

Use TypeScript, Tailwind CSS and accessible components. Generate client types from OpenAPI. Validate requests with Pydantic. Separate wallet, ledger, budget, reporting, recurrence, import, reconciliation and backup services. Use SQLAlchemy and Alembic when adding PostgreSQL. Both repositories must pass the same contract tests.

### API surface under /api/v1

GET /me, /dashboard and /reports/{spending|income-expense|net-worth}. GET and PATCH /settings. GET and POST /wallets, /categories, /budgets and /recurring-rules. PATCH individual resources by ID. POST /wallets/{id}/archive and /wallets/{id}/reconciliations. GET /wallets/{id}/balance.

GET and POST /transactions. GET, PATCH and DELETE /transactions/{id}. DELETE voids the record. Use GET /history and POST /refunds or /restore beneath that resource. GET /occurrences and POST /occurrences/{id}/pay or /skip. Use cursor pagination ordered by effective date and ID.

POST /imports/preview, /imports/{id}/commit and /imports/{id}/undo. GET /exports/transactions.csv and /exports/backup.json. Authorize each resource by session owner. Never accept client-generated ledger postings.

### Example transfer contract

POST /api/v1/transactions with Idempotency-Key set to a fresh UUID. Abbreviated IDs below stand for UUIDs.

{"kind":"TRANSFER","wallet_id":"W01","destination_wallet_id":"W02","amount_minor":"200000","fee_minor":"1500","currency":"PHP","effective_date":"2026-06-15"}

201 Created    {"id":"T002","revision":1,"kind":"TRANSFER","status":"POSTED","currency":"PHP","amount_minor":"200000"}

Require If-Match on revisions. Return 400 invalid input, 401 missing session, 403 denied, 404 absent resource, 409 duplicate or key conflict, 412 stale revision, 422 accounting violation, 429 throttled or 503 storage unavailable, integrity failure or unresolved write. Include a stable code, safe message, optional field and request ID.

## 6. Sheets storage specification

The owner controls a restricted Drive file. Only the Python service writes. Prefer managed credentials and a dedicated service identity with file-level access. For user-selected files consider drive.file. Keep credentials out of browsers. Prohibit manual edits, spreadsheet formulas and row-number identifiers. Use literal strings or RAW input. Neutralize dangerous CSV prefixes and preserve original text in JSON.

### Tab dictionary

Trifold - Database   /   Schema v1   /   17 tabs. Reserve Trifold - Insights for a separate, sanitized, read-only file in Phase 2. IDs are UUIDs. Dates use YYYY-MM-DD and timestamps use UTC ISO 8601. Amounts ending in _minor are integer strings. Revisions and counts are integers. Status, class, kind and type use controlled values. A question mark marks optional fields. Scope every tab to the single owner in Meta.

Meta — schema_version, owner_id, currency, timezone, ledger_version, updated_at

Wallets — id, owner_id, name, type, currency, credit_limit_minor?, statement_day?, due_day?, statement_balance_minor?, icon, color, include_net_worth, status, revision

Accounts — id, owner_id, class, wallet_id?, category_id?, currency, status

Categories — id, parent_id?, name, kind, icon, color, status, revision

Transactions — id, revision, kind, effective_date, occurred_at?, currency, merchant?, notes?, original_id?, status, source, import_id?, created_at

Postings — id, transaction_id, revision, account_id, amount_minor, currency, line_no, original_posting_id?

Tags — id, name, status. TransactionTags — transaction_id, revision, tag_id

Budgets — id, category_id?, wallet_id?, period_start, period_end_exclusive, limit_minor, warning_pct, revision

RecurringRules — id, template_json, frequency, interval, start_date, end_date?, anchor_day?, lead_days, mode, status, revision

Occurrences — id, rule_id, due_date, status, transaction_id?, revision

Reconciliations — id, wallet_id, as_of, expected_minor, actual_minor, adjustment_id?, status

Imports — id, source, file_hash, status, row_count, created_at. ImportRows — import_id, row_no, source_id?, fingerprint, transaction_id?, status

Requests — idempotency_key, request_hash, resource_id, result_revision, created_at

AuditLog — id, entity_type, entity_id, revision, action, actor_id, timestamp, checksum

Settings — key, value_json, revision. Store one row per key. Keep credentials outside the workbook.

### Consistency and recovery

Run exactly one active writer process for browser requests, imports and recurring jobs. Under an exclusive lock, check request key and hash, revision, references, currency and zero-sum postings. Write headers, postings, audit, request record and version in one atomic batch at deterministic ranges. Verify the committed IDs before confirming success. Stage large imports in chunks and expose only committed batches.

Atomic batches do not isolate competing readers and writers. On ambiguous timeout, block subsequent writes and inspect intended ranges and request record. Never blindly retry an append. Resolve uncertain outcomes before resuming. Use bounded exponential backoff with jitter for throttling.

Load in chunks and index IDs, latest revisions, wallets, categories, dates and refund links in memory. Cache reports by ledger version. Rebuild on restart or unexpected change. Check headers, formulas, duplicates, orphaned references, revision gaps, currencies, sums and checkpoints. Freeze writes on failure, snapshot, reconcile or restore and revalidate.

Planning load — 20 entries daily gives 7,300 annually and 36,500 in five years. At 2.5 postings per entry, expect 91,250 posting rows. Published Sheets REST limits at review were 300 reads and 300 writes per project per minute, each capped at 60 per user per project. Target payloads below 2 MB. Processing times out at 180 seconds. Drive lists 20 million cells or 100 MB. Recheck limits before deployment.

## 7. Privacy, operations and Jupiter

Use Google OpenID Connect with a maintained library. Validate issuer, audience, expiration, nonce and state. Allowlist the verified subject. Use revocable sessions, Secure HttpOnly SameSite cookies, CSRF protection, TLS and restricted caching. Require recent authentication for exports and deletion. Redact financial details from logs. Encrypt backups and use synthetic test records.

Target p95 saves under three seconds on Sheets and one second on PostgreSQL. Target mobile load under 2.5 seconds and search under one second at 50,000 synthetic entries. Retain 30 daily and 12 monthly encrypted backups outside the ledger. Test restores quarterly. Target at most 24 hours of data loss and four hours to restore.

Planning cost — Sheets REST carries no additional API fee. Estimate US$0–10 monthly for a small free-tier deployment or US$10–30 for more predictable hosting. Verify actual hosting, retention and cold starts before launch. Domain, AI usage, taxes and delivery fees are separate.

### Future read-only analytics

Publish Summary, DailySpending, MonthlyTrends, BudgetStatus, UpcomingBills, RecurringCosts, SpendingSignals and DataStatus to a separate restricted file. Include ledger version, validation status and refresh time. Exclude account numbers, exact merchants, notes, names, receipts and wallet balances by default. Example BudgetStatus row — 2026-06 | Food | ₱10,000 | ₱8,200 | 82%.

Approve fields, verify a read-only connection, choose rules and channels, then authorize a scheduler and test delivery. File access alone schedules nothing. Suppress stale results, deduplicate each threshold and period, and support independent revocation of access, publication and alerts.

Suggested rules — 80% and 100% budget use, bills due in three days and one day, cards due in seven and three days, Monday reviews and prior-month summaries on the first. Flag seven-day spending above 150% of the median of eight prior complete weeks with at least ₱500 excess. Require adequate history and explain exclusions.

## 8. Migration and acceptance

Review migration at 25,000 transactions, startup over 30 seconds, repeated performance misses or frequent large imports. Migrate before introducing concurrent writers, household sharing or bank feeds. SQLite is an alternative for a single host with persistent storage.

Create owner-scoped relational tables with UUID keys, foreign keys, unique transaction revisions, occurrence keys, request keys and reliable source IDs. Add deferred balance checks and indexes for owner/date, account/revision, due date and source fingerprint. Commit ledger and publication outbox together. A failed mirror refresh must leave the ledger writable.

Freeze writes, export and checksum all revisions, validate in staging, compare IDs, counts, balances to the centavo, budgets, monthly reports, liabilities and reconciliation history. Switch adapters after approval. Retain the restricted read-only original. Reconcile post-cutover writes before any rollback. Allow an estimated 3–6 engineering days for a clean, modest ledger.

### Release gates

Accounting — Opening ₱10,000 yields zero income. Spending ₱185.50 leaves ₱9,814.50. One hundred ₱0.01 purchases deduct exactly ₱1. Reject ₱10.555. Verify every worked example, excess refunds, same-wallet transfers, revisions, voids and restores.

Scheduling — Separate June 30 at 23:59 Manila from July 1 at midnight. Test leap years, March 31 restoration, missed jobs and repeat runs. Confirm one entry per paid occurrence.

Resilience — Retry identical requests, reject stale edits and conflicting keys, interrupt transfers, simulate quota failures, detect tampering, import a statement twice and retain legitimate repeated purchases. Verify formula safety, unauthorized access denial, restored IDs and totals, stale summary suppression and alert deduplication.

Delivery — Use the trifold monorepo with frontend (trifold-web), backend (trifold-api), docs and scripts. Start with a local, synthetic ledger for entry and balance tests. Before real data, require owner authentication, the restricted Sheets adapter, serialized writes, independent backups and recovery tests. Keep deployment and alerts off during development.

Development snapshot v0.1 — The local Next.js and FastAPI demo supports wallet selection, monthly history, search, income, expenses, transfers, revisions and voids. Data resets when the API restarts. Four API tests and a production build passed. A test through the Next.js proxy confirmed a ₱185 expense changed GCash from ₱4,500 to ₱4,315. The blank workbook and schema.json define 17 tabs. No production ledger, authentication or deployment is active.

### Implementation decisions

Approved baseline — Trifold and the mobile and desktop HTML prototype. Use a three-panel emerald mark, charcoal text, white surfaces and a centered mobile add button. Desktop keeps the ledger between navigation and category spending. Preserve the approved interaction model while building the Next.js client.

## 9. Reference links

Money Lover product overview

Money Lover plans

Philippine App Store listing

Money Lover workflow guides

Sheets API quotas and pricing

Drive file limits

Sheets API authorization

Atomic batches and concurrent edits

Google OpenID Connect

Next.js authentication

FastAPI features

PostgreSQL transactions

OWASP CSV injection
