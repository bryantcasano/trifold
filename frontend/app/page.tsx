"use client";
import Amount, { minor } from "./Amount";
import { useEffect, useState, useRef } from "react";

type Wallet = {
  id: string;
  name: string;
  balance_minor: string;
  opening_minor: string;
};
type Entry = {
  id: string;
  revision: number;
  kind: string;
  notes: string;
  amount_minor: string;
  category: string | null;
  wallet_id: string;
  destination_wallet_id: string | null;
  effective_date: string;
  postings: Record<string, string>;
};
type Data = {
  mode: string;
  budgets: { start: string; amount_minor: string; category: string }[];
  wallets: Wallet[];
  transactions: Entry[];
  expenses: string[];
  incomes: string[];
};
const php = (v: bigint) =>
  (v < 0n ? "−" : "") +
  "₱" +
  ((v < 0n ? -v : v) / 100n).toLocaleString("en-US") +
  "." +
  String((v < 0n ? -v : v) % 100n).padStart(2, "0");
const today = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Manila" });
const dateText = (s: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(s + "T12:00Z").toLocaleDateString("en-US", {
    ...opts,
    timeZone: "UTC",
  });
const url = "/api/v1/";
import { Icon, Badge, color } from "./Icons";
function price(n: bigint) {
  return (
    <span className={"num " + (n < 0n ? "red" : "blue")}>
      {n > 0n ? "+" : ""}
      {php(n)}
    </span>
  );
}
export default function Page() {
  const [data, set] = useState<Data>(),
    [id, select] = useState(""),
    [month, period] = useState(""),
    [draft, open] = useState<Entry | null>(),
    [kind, type] = useState("EXPENSE"),
    [notice, alert] = useState(""),
    [busy, wait] = useState(false),
    [key, rekey] = useState(""),
    [query, search] = useState("");
  const [gate, screen] = useState(0),
    [view, show] = useState("Transactions"),
    [flow, toggle] = useState(false),
    [compact, phone] = useState(false);
  const [panel, popup] = useState(""),
    [limit, setLimit] = useState(""),
    [category, choose] = useState(""),
    [tab, setTab] = useState("");
  const touch = useRef([0, 0]);
  const [undo, remember] = useState<{ t: Entry; rev: number } | null>(null);
  async function load() {
    try {
      const r = await fetch(url + "dashboard", { cache: "no-store" });
      if (!r.ok) {
        set(undefined);
        screen(r.status);
        alert("");
        return;
      }
      screen(0);
      set(await r.json());
      alert("");
    } catch {
      alert(
        "Cannot refresh the ledger. Check the local API and reload before entering more data.",
      );
    }
  }
  useEffect(() => {
    period(today().slice(0, 7));
    void load();
  }, []);
  async function setup() {
    wait(true);
    try {
      const res = await fetch(url + "setup", { method: "POST" });
      if (!res.ok) throw Error();
      await load();
    } catch {
      alert(
        "Could not confirm creation. Check Drive and the local pointer before retrying.",
      );
    } finally {
      wait(false);
    }
  }
  if (!data)
    return (
      <section className="welcome">
        <img src="/trifold.svg" alt="Trifold" width="154" />
        {gate === 401 ? (
          <>
            <h2>Personal finance</h2>
            <p>
              Use the configured owner account. Trifold requests access to files
              it creates or you explicitly open with it.
            </p>
            {location.search.includes("auth=failed") && (
              <p role="alert">
                Sign-in failed. Check the owner email and permissions.
              </p>
            )}
            <a className="action" href="http://127.0.0.1:8000/auth/login">
              Sign in with Google
            </a>
          </>
        ) : gate === 428 ? (
          <>
            <h2>Start with an empty ledger</h2>
            <p>
              Create a new private Trifold - Database workbook in your Google
              Drive. Demo transactions stay separate. If you already have a
              workbook, restore its local pointer first.
            </p>
            <button disabled={busy} className="action" onClick={setup}>
              Create blank workbook
            </button>
          </>
        ) : gate ? (
          <p role="alert">
            Ledger unavailable. Check connectivity and workbook integrity before
            retrying.
          </p>
        ) : null}
        <div>{notice || (!gate ? "Loading Trifold…" : "")}</div>
      </section>
    );
  const { wallets, transactions, expenses, incomes } = data;
  const all = id === "all";
  const wallet = all
    ? {
        id: "all",
        name: "All wallets",
        balance_minor: String(
          wallets.reduce((n, x) => n + BigInt(x.balance_minor), 0n),
        ),
        opening_minor: String(
          wallets.reduce((n, x) => n + BigInt(x.opening_minor), 0n),
        ),
      }
    : wallets.find((x) => x.id === id) || wallets[0];
  const from = all ? wallets[0].id : wallet.id;
  const shift = (i: number) => {
    const d = new Date(month + "-01T00:00Z");
    d.setUTCMonth(d.getUTCMonth() + i);
    return d.toISOString().slice(0, 7);
  };
  const value = (t: Entry) =>
    all
      ? wallets.reduce((n, x) => n + BigInt(t.postings[x.id] || 0), 0n)
      : BigInt(t.postings[wallet.id] || 0);
  const balance = (end: string) =>
    transactions
      .filter((t) => t.effective_date < end)
      .reduce((a, t) => a + value(t), BigInt(wallet.opening_minor));
  const rows = transactions
    .filter((t) => (all || value(t)) && t.effective_date.startsWith(month))
    .sort((a, b) => b.effective_date.localeCompare(a.effective_date));
  const shown = rows.filter((t) =>
    [t.category || "Transfer", t.notes, t.effective_date]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const spend = expenses
    .map((cat) => ({
      cat,
      n: rows
        .filter((t) => t.category === cat)
        .reduce((a, t) => a - value(t), 0n),
    }))
    .filter((x) => x.n > 0n);
  const total = spend.reduce((a, x) => a + x.n, 0n);
  const options = wallets.map((x) => (
    <option key={x.id} value={x.id}>
      {x.name}
    </option>
  ));
  function edit(t: Entry | null) {
    popup("");
    choose(t?.category || expenses[0]);
    rekey(crypto.randomUUID());
    open(t);
    type(t?.kind || "EXPENSE");
    alert("");
  }
  async function write(f: FormData | null) {
    if (busy) return;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    };
    if (draft) headers["If-Match"] = '"' + draft.revision + '"';
    let body;
    if (f) {
      const amount = minor(String(f.get("amount")));
      body = JSON.stringify({
        kind,
        amount_minor: String(amount),
        wallet_id: f.get("wallet"),
        category: kind === "TRANSFER" ? null : category,
        destination_wallet_id: f.get("destination"),
        notes: f.get("notes"),
        effective_date: f.get("date"),
      });
    }
    wait(true);
    try {
      const res = await fetch(
        url + "transactions" + (draft ? "/" + draft.id : ""),
        { method: !f ? "DELETE" : draft ? "PATCH" : "POST", headers, body },
      );
      if (res.status === 401) {
        open(undefined);
        await load();
        return;
      }
      if (!res.ok) {
        if (res.status === 503) {
          alert(
            "Save unconfirmed. Reload and verify the transaction before retrying.",
          );
          return;
        }
        alert(
          res.status === 422
            ? "Check the amount and select different wallets for a transfer."
            : "Request rejected. Reload to check the latest revision.",
        );
        return;
      }
      if (f) {
        select(String(f.get("wallet")));
        period(String(f.get("date")).slice(0, 7));
      }
      const saved = await res.json();
      remember(!f && draft ? { t: draft, rev: saved.revision } : null);
      show("Transactions");
      open(undefined);
      search("");
      await load();
    } catch {
      alert("Save unconfirmed. Retry the same request or reload to verify.");
    } finally {
      wait(false);
    }
  }
  async function restore() {
    if (!undo) return;
    wait(true);
    try {
      const res = await fetch(url + "transactions/" + undo.t.id + "/restore", {
        method: "POST",
        headers: {
          "Idempotency-Key": crypto.randomUUID(),
          "If-Match": '"' + undo.rev + '"',
        },
      });
      if (!res.ok) throw Error();
      remember(null);
      await load();
    } catch {
      alert("Cannot confirm restore. Reload to check the current revision.");
    } finally {
      wait(false);
    }
  }
  async function budget(category: string, amount: string) {
    wait(true);
    try {
      const res = await fetch(url + "budgets", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          category,
          month,
          amount_minor: String(minor(amount)),
        }),
      });
      if (!res.ok) throw Error();
      popup("");
      await load();
    } catch {
      alert("Budget not confirmed. Check the limit and refresh.");
    } finally {
      wait(false);
    }
  }

  const monthTitle = dateText(month + "-01", {
    month: "long",
    year: "numeric",
  });
  function navButton(v: string) {
    return (
      <button
        key={v}
        className={view === v ? "on" : ""}
        onClick={() => {
          show(v);
          window.scrollTo(0, 0);
        }}
      >
        <Icon name={v} />
        {v}
      </button>
    );
  }
  const sum = wallets.reduce((s, x) => s + BigInt(x.balance_minor), 0n);
  const overview = [
    ...wallets,
    { id: "all", name: "All wallets", balance_minor: String(sum) },
  ].map((x) => (
    <button
      className="row"
      key={x.id}
      onClick={() => {
        select(x.id);
        show("Transactions");
        popup("");
        window.scrollTo(0, 0);
      }}
    >
      <Badge />
      <b className="grow">{x.name}</b>
      {price(BigInt(x.balance_minor))}
    </button>
  ));
  const delta = balance(shift(1)) - balance(month);
  const income = rows
    .filter((t) => t.kind === "INCOME")
    .reduce((a, t) => a + value(t), 0n);
  const status = data.mode === "demo" ? "Demo · Sample data" : "Google Sheets";

  const chart = (
    <section>
      <h3 className="row">Spending by category</h3>
      <div className="pair">
        Total expenses<b>{php(total)}</b>
      </div>
      {spend.map(({ cat, n }) => (
        <div className="row" key={cat}>
          <Badge name={cat} />
          <div className="grow">
            {cat}
            <div className="track">
              <div
                style={{
                  background: color(cat),
                  width: Number((n * 10000n) / total) / 100 + "%",
                }}
              />
            </div>
          </div>
          {php(n)}
        </div>
      ))}
    </section>
  );
  const settings = (
    <>
      <button className="row" onClick={() => popup("My wallets")}>
        <Badge />
        <b className="grow">Wallets</b>›
      </button>
      <button
        className="row"
        onClick={() => {
          edit(null);
          type("TRANSFER");
        }}
      >
        <Badge name="Transfer" />
        <b className="grow">Transfer</b>›
      </button>
      <button
        className="row"
        onClick={() => {
          toggle(!flow);
          popup("");
        }}
      >
        <Badge name="Budgets" />
        <b className="grow">Overview</b>
        {flow ? "Inflow / outflow" : "Balances"}
      </button>
      {data.mode === "google" && (
        <button
          className="wide"
          onClick={async () => {
            const r = await fetch(url + "logout", { method: "POST" });
            if (r.ok) location.reload();
            else alert("Logout failed");
          }}
        >
          Sign out
        </button>
      )}
    </>
  );
  function entries(list: Entry[]) {
    const days = new Map<string, Entry[]>();
    for (const t of list) {
      const day = t.effective_date;
      if (!days.has(day)) days.set(day, []);
      days.get(day)!.push(t);
    }
    if (!list.length)
      return (
        <section className="empty">
          {query ? "No matching transactions" : "No transactions this month"}
        </section>
      );
    return Array.from(days, ([day, items]) => (
      <section key={day}>
        <div className="row day">
          <strong>{day.slice(-2)}</strong>
          <div className="grow">
            {dateText(day, { weekday: "long" })}
            <small>{monthTitle}</small>
          </div>
          {price(items.reduce((a, t) => a + value(t), 0n))}
        </div>
        {items.map((t) => {
          const source = wallets.find((x) => x.id === t.wallet_id)?.name;
          return (
            <button key={t.id} className="row" onClick={() => edit(t)}>
              <Badge name={t.category || "Transfer"} />
              <span className="grow">
                <b>
                  {t.category ||
                    (all
                      ? "Transfer"
                      : value(t) > 0n
                        ? "Transfer in"
                        : "Transfer out")}
                </b>
                <small>
                  {t.kind === "TRANSFER"
                    ? source +
                      " → " +
                      wallets.find((x) => x.id === t.destination_wallet_id)
                        ?.name
                    : t.notes || source}
                </small>
              </span>
              {all && t.kind === "TRANSFER"
                ? php(BigInt(t.amount_minor))
                : price(value(t))}
            </button>
          );
        })}
      </section>
    ));
  }
  function findEntries() {
    search("");
    popup("Search");
  }
  const report = (
    <button className="wide" onClick={() => popup("Report")}>
      View report
    </button>
  );
  const monthly = view === "Transactions" || view === "Budgets";
  return (
    <div id="app" className={compact ? "mobile" : ""}>
      <div id="rail">
        <section>
          <div className="brand">
            <Icon name="wallet" />
            My wallets
          </div>
          <button className="primary" onClick={() => edit(null)}>
            <Icon name="Add" />
            Add entry
          </button>
          {["Transactions", "Home", "Budgets", "Account"].map(navButton)}
          <button onClick={findEntries}>
            <Icon name="search" />
            Search
          </button>
          <button onClick={() => popup("Report")}>
            <Icon name="calendar" />
            Report
          </button>
        </section>
        <section>
          <button onClick={() => phone(true)}>Mobile view ↗</button>
          <div className="foot">{status} · PHP</div>
        </section>
      </div>
      <main
        onTouchStart={(e) => {
          touch.current = [e.touches[0].clientX, e.touches[0].clientY];
        }}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - touch.current[0];
          if (
            monthly &&
            Math.abs(dx) > 75 &&
            Math.abs(dx) >
              2 * Math.abs(e.changedTouches[0].clientY - touch.current[1])
          )
            period(shift(dx < 0 ? 1 : -1));
        }}
      >
        {compact && (
          <button className="mobileSwitch" onClick={() => phone(false)}>
            ← Desktop view
          </button>
        )}
        <header>
          <div className="flex">
            <button className="grow" onClick={() => popup("My wallets")}>
              <div className="flex walletPicker">
                <Badge />
                <div>
                  {wallet.name} ▾<h3>{php(BigInt(wallet.balance_minor))}</h3>
                </div>
              </div>
            </button>
            <button aria-label="Search" onClick={findEntries}>
              <Icon name="search" />
            </button>
            <label className="date">
              <Icon name="calendar" />
              <input
                aria-label="Select month"
                type="month"
                value={month}
                onChange={(e) => {
                  if (e.target.value) period(e.target.value);
                }}
              />
            </label>
            <button aria-label="Options" onClick={() => popup("Options")}>
              <Icon name="more" />
            </button>
          </div>
          {monthly && (
            <div className="tabs">
              {[-1, 0, 1].map((i) => (
                <button
                  key={i}
                  className={i ? "" : "on"}
                  title={i ? "Change month" : "Return to this month"}
                  onClick={() => period(i ? shift(i) : today().slice(0, 7))}
                >
                  {dateText(shift(i) + "-01", {
                    month: "long",
                    year: i ? undefined : "numeric",
                  }).toUpperCase()}
                </button>
              ))}
            </div>
          )}
        </header>
        {draft === undefined && notice && <p role="alert">{notice}</p>}
        {undo && (
          <button id="toast" disabled={busy} onClick={restore}>
            Transaction deleted <b>Undo</b>
          </button>
        )}
        {view === "Home" ? (
          <>
            <section>
              <h3 className="row">Total balance {price(sum)}</h3>
              {overview}
            </section>
            {report}
          </>
        ) : view === "Account" ? (
          <section>
            <h3 className="row">Account · {status}</h3>
            {settings}
          </section>
        ) : view === "Budgets" ? (
          <section>
            <h3 className="row">Budgets · All wallets</h3>
            {expenses.map((cat) => {
              const n = transactions
                .filter(
                  (t) =>
                    t.category === cat && t.effective_date.startsWith(month),
                )
                .reduce((a, t) => a + BigInt(t.amount_minor), 0n);
              const cap = BigInt(
                data.budgets.find(
                  (b) => b.category === cat && b.start.startsWith(month),
                )?.amount_minor || "0",
              );
              const percent = cap
                ? Math.round((Number(n) * 100) / Number(cap))
                : 0;
              return (
                <button
                  key={cat}
                  className="row"
                  onClick={() => {
                    setLimit(cat);
                    popup("Monthly limit");
                  }}
                >
                  <Badge name={cat} />
                  <div className="grow">
                    <b>{cat}</b>
                    <small>
                      {php(n)} of {php(cap)}
                    </small>
                    <div className="track">
                      <div
                        style={{
                          background:
                            n > cap
                              ? "#de3945"
                              : percent > 80
                                ? "orange"
                                : "#0aaf55",
                          width: Math.min(100, percent) + "%",
                        }}
                      />
                    </div>
                  </div>
                  <b className={cap && n > cap ? "red" : ""}>
                    {cap ? percent + "%" : "Set limit"}
                  </b>
                </button>
              );
            })}
          </section>
        ) : (
          <>
            <section className="summary">
              <div className="pair">
                {flow ? "Inflow" : "Opening balance"}
                <b>
                  {price(
                    flow
                      ? rows.reduce(
                          (s, t) => s + (value(t) > 0n ? value(t) : 0n),
                          0n,
                        )
                      : balance(month),
                  )}
                </b>
              </div>
              <div className="pair">
                {flow ? "Outflow" : "Ending balance"}
                <b>
                  {price(
                    flow
                      ? rows.reduce(
                          (s, t) => s + (value(t) < 0n ? value(t) : 0n),
                          0n,
                        )
                      : balance(shift(1)),
                  )}
                </b>
              </div>
              <div className="pair">
                <span />
                <div className="net" aria-label="Net change">
                  {price(delta)}
                </div>
              </div>
              {report}
            </section>
            {entries(rows)}
          </>
        )}
        <div className="foot">{status} · PHP · Manila</div>
      </main>
      <aside>
        <section>
          <div className="muted">
            {monthTitle} · {wallet.name}
          </div>
          {chart}
        </section>
        <section>
          <h3 className="row">Wallet balances</h3>
          {overview}
        </section>
      </aside>
      <nav>
        {navButton("Home")}
        {navButton("Transactions")}
        <button
          aria-label="New transaction"
          className="plus"
          onClick={() => edit(null)}
        >
          <Icon name="Add" />
        </button>
        {navButton("Budgets")}
        {navButton("Account")}
      </nav>
      {draft !== undefined && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={(e) => (busy ? e.preventDefault() : open(undefined))}
        >
          <form
            className="editor"
            onSubmit={(e) => {
              e.preventDefault();
              void write(new FormData(e.currentTarget));
            }}
          >
            <header className="flex">
              <button
                type="button"
                aria-label="Close"
                disabled={busy}
                onClick={() => open(undefined)}
              >
                <Icon name="close" />
              </button>
              <h3 className="grow">{draft ? "Edit" : "Add"} transaction</h3>
              <button className="green" disabled={busy}>
                Save
              </button>
            </header>
            <Amount
              busy={busy}
              expense={kind === "EXPENSE"}
              initial={
                draft ? (Number(draft.amount_minor) / 100).toFixed(2) : ""
              }
            />
            <button
              type="button"
              className="row"
              onClick={() => {
                setTab(kind);
                popup("Select category");
              }}
            >
              <Badge name={kind === "TRANSFER" ? "Transfer" : category} />
              <b className="grow">
                {kind === "TRANSFER" ? "Transfer" : category}
              </b>
              ›
            </button>
            <label className="row">
              <Icon name="note" />
              <input
                name="notes"
                aria-label="Note"
                placeholder="Note"
                maxLength={200}
                defaultValue={draft?.notes}
              />
            </label>
            <label className="row">
              <Icon name="calendar" />{" "}
              <input
                aria-label="Date"
                name="date"
                type="date"
                required
                defaultValue={
                  draft?.effective_date ||
                  (today().startsWith(month) ? today() : month + "-01")
                }
              />
            </label>
            <label className="row">
              <Icon name="wallet" />
              {kind === "TRANSFER" ? "From" : ""}
              <select
                aria-label="Wallet"
                name="wallet"
                defaultValue={draft?.wallet_id || from}
              >
                {options}
              </select>
            </label>
            {kind === "TRANSFER" ? (
              <label className="row">
                <Icon name="wallet" />
                To
                <select
                  name="destination"
                  defaultValue={
                    draft?.destination_wallet_id ||
                    wallets.find((x) => x.id !== (draft?.wallet_id || from))?.id
                  }
                >
                  {options}
                </select>
              </label>
            ) : null}
            {notice && <p role="alert">{notice}</p>}
            {draft && (
              <button
                type="button"
                className="wide red"
                disabled={busy}
                onClick={() => {
                  if (confirm("Void this transaction?")) void write(null);
                }}
              >
                Delete transaction
              </button>
            )}
          </form>
        </dialog>
      )}

      {panel && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={() => popup("")}
        >
          <header className="flex">
            <button aria-label="Close" onClick={() => popup("")}>
              <Icon name="close" />
            </button>
            <h3 className="grow">
              {panel === "Report"
                ? monthTitle
                : panel === "Search"
                  ? "Search " + wallet.name
                  : panel}
            </h3>
          </header>
          {panel === "My wallets" ? (
            overview
          ) : panel === "Options" ? (
            settings
          ) : panel === "Search" ? (
            <>
              <input
                autoFocus
                placeholder="Category, note or date"
                aria-label="Search entries"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {entries(shown)}
            </>
          ) : panel === "Report" ? (
            <>
              <div className="pair">
                Wallet<b>{wallet.name}</b>
              </div>
              <div className="pair">
                Income<b>{php(income)}</b>
              </div>
              {chart}
              <div className="pair">
                Income less expenses<b>{php(income - total)}</b>
              </div>
              <div className="muted">Internal transfers excluded</div>
            </>
          ) : panel === "Monthly limit" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void budget(
                  limit,
                  String(new FormData(e.currentTarget).get("cap")),
                );
              }}
            >
              <label className="row">
                {limit}
                <input
                  name="cap"
                  required
                  pattern="[0-9]{1,10}([.][0-9]{1,2})?"
                  inputMode="decimal"
                  placeholder="PHP monthly limit"
                  defaultValue={
                    (Number(
                      data.budgets.find(
                        (b) =>
                          b.category === limit && b.start.startsWith(month),
                      )?.amount_minor,
                    ) || 0) / 100 || ""
                  }
                />
              </label>
              {notice && <p role="alert">{notice}</p>}
              <button className="wide" disabled={busy}>
                Save
              </button>
            </form>
          ) : (
            <>
              <div className="tabs">
                {["EXPENSE", "INCOME", "TRANSFER"].map((k) => (
                  <button
                    key={k}
                    className={tab === k ? "on" : ""}
                    onClick={() => setTab(k)}
                  >
                    {k}
                  </button>
                ))}
              </div>
              {(tab === "EXPENSE"
                ? expenses
                : tab === "INCOME"
                  ? incomes
                  : ["Transfer"]
              ).map((c, i) => (
                <div key={c}>
                  {tab === "EXPENSE" && (i === 0 || i === 3) && (
                    <div className="muted">
                      {i ? "More categories" : "Frequently used"}
                    </div>
                  )}
                  <button
                    className="row"
                    onClick={() => {
                      choose(c);
                      type(tab);
                      popup("");
                    }}
                  >
                    <Badge name={c} />
                    <b className="grow">{c}</b>
                    {kind === tab && (tab === "TRANSFER" || category === c)
                      ? "✓"
                      : "›"}
                  </button>
                </div>
              ))}
            </>
          )}
        </dialog>
      )}
    </div>
  );
}
