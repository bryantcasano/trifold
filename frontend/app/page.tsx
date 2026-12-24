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
const icons: Record<string, string> = {
  "Food & Dining": "🍴",
  Transport: "🚙",
  Groceries: "🛒",
  Transfer: "⇄",
  Salary: "💵",
  Shopping: "🛍️",
};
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
    [t.category || "Transfer", t.notes]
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
        category: f.get("category"),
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
      await load();
    } catch {
      alert("Budget not confirmed. Check the limit and refresh.");
    } finally {
      wait(false);
    }
  }
  const tabs = ["Home", "Transactions", "Budgets", "Account"];
  const navigation = tabs.map((v) => (
    <button
      key={v}
      className={view === v ? "active" : ""}
      onClick={() => {
        show(v);
        window.scrollTo(0, 0);
      }}
    >
      {v}
    </button>
  ));
  const overview = wallets.map((x) => (
    <button
      className={wallet.id === x.id ? "active" : ""}
      key={x.id}
      onClick={() => {
        select(x.id);
        show("Transactions");
      }}
    >
      {x.name}
      <b>{php(BigInt(x.balance_minor))}</b>
    </button>
  ));
  const delta = balance(shift(1)) - balance(month);
  const income = rows
    .filter((t) => t.kind === "INCOME")
    .reduce((a, t) => a + value(t), 0n);
  const status = data.mode === "demo" ? "Demo · Sample data" : "Google Sheets";
  return (
    <div className={compact ? "shell compact" : "shell"}>
      <aside>
        <img src="/trifold.svg" alt="Trifold" width="145" />
        <small>{status} · PHP</small>
        <button className="action" onClick={() => edit(null)}>
          ＋ Add transaction
        </button>
        {navigation}
        <h4>Wallets</h4>
        {overview}
        <button onClick={() => phone(true)}>Mobile view ↗</button>
      </aside>
      <main
        onTouchStart={(e) => {
          touch.current = [e.touches[0].clientX, e.touches[0].clientY];
        }}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - touch.current[0];
          if (
            Math.abs(dx) > 75 &&
            Math.abs(dx) >
              2 * Math.abs(e.changedTouches[0].clientY - touch.current[1])
          )
            period(shift(dx < 0 ? 1 : -1));
        }}
      >
        {compact && (
          <button onClick={() => phone(false)}>← Desktop view</button>
        )}
        <header>
          <div className="line tools">
            <div>
              <select
                aria-label="Wallet"
                value={wallet.id}
                onChange={(e) => select(e.target.value)}
              >
                <option value="all">All wallets</option>
                {options}
              </select>
              <h2>{php(BigInt(wallet.balance_minor))}</h2>
            </div>
            <input
              aria-label="Month"
              type="month"
              value={month}
              onChange={(e) => {
                if (e.currentTarget.value) period(e.currentTarget.value);
              }}
            />
            <input
              aria-label="Search"
              placeholder="Search entries"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <div className="months">
            {[-1, 0, 1].map((i) => (
              <button
                key={i}
                title={i ? "Change month" : "Return to this month"}
                onClick={() => period(i ? shift(i) : today().slice(0, 7))}
              >
                {dateText(shift(i) + "-01", {
                  month: "short",
                  year: i ? undefined : "numeric",
                })}
              </button>
            ))}
          </div>
        </header>
        {draft === undefined && notice && <p role="alert">{notice}</p>}
        {undo && (
          <button disabled={busy} onClick={restore}>
            Transaction deleted <b>Undo</b>
          </button>
        )}
        {view === "Home" ? (
          <section>
            <h3 className="line">Wallets</h3>
            {overview}
            <button
              onClick={() => {
                select("all");
                show("Transactions");
              }}
            >
              All wallets{" "}
              <b>
                {php(wallets.reduce((s, x) => s + BigInt(x.balance_minor), 0n))}
              </b>
            </button>
          </section>
        ) : view === "Account" ? (
          <section>
            <h3 className="line">{status} · Manila</h3>
            <button onClick={() => toggle(!flow)}>
              Overview <b>{flow ? "Inflow / outflow" : "Balances"} ↻</b>
            </button>
            <button onClick={() => edit(null)}>New entry</button>
            {data.mode === "google" && (
              <button
                onClick={async () => {
                  const r = await fetch(url + "logout", { method: "POST" });
                  if (r.ok) location.reload();
                  else alert("Logout failed");
                }}
              >
                Sign out
              </button>
            )}
          </section>
        ) : view === "Budgets" ? (
          <section>
            <h3 className="line">Monthly budgets · All wallets</h3>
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
              return (
                <form
                  className="limit"
                  key={cat + month + cap}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void budget(
                      cat,
                      String(new FormData(e.currentTarget).get("cap")),
                    );
                  }}
                >
                  <div className="line">
                    <b>{cat}</b>
                    <span className={cap && n > cap ? "red" : ""}>
                      {php(n)} spent
                    </span>
                  </div>
                  {cap > 0n && (
                    <>
                      <progress max="100" value={Number((n * 100n) / cap)} />
                      <small>{php(cap - n)} remaining</small>
                    </>
                  )}
                  <div className="line">
                    <input
                      aria-label={cat + " monthly limit"}
                      name="cap"
                      required
                      pattern="[0-9]{1,10}([.][0-9]{1,2})?"
                      inputMode="decimal"
                      placeholder="PHP monthly limit"
                      defaultValue={cap ? (Number(cap) / 100).toFixed(2) : ""}
                    />
                    <button disabled={busy}>Save</button>
                  </div>
                </form>
              );
            })}
          </section>
        ) : (
          <>
            <section>
              {flow ? (
                <>
                  <div className="line">
                    Inflow
                    <b className="blue">
                      {php(
                        rows.reduce(
                          (s, t) => s + (value(t) > 0n ? value(t) : 0n),
                          0n,
                        ),
                      )}
                    </b>
                  </div>
                  <div className="line">
                    Outflow
                    <b className="red">
                      {php(
                        rows.reduce(
                          (s, t) => s + (value(t) < 0n ? -value(t) : 0n),
                          0n,
                        ),
                      )}
                    </b>
                  </div>
                </>
              ) : (
                <>
                  <div className="line">
                    Opening balance<b>{php(balance(month))}</b>
                  </div>
                  <div className="line">
                    Ending balance<b>{php(balance(shift(1)))}</b>
                  </div>
                </>
              )}
              <div className="line">
                Net change
                <b className={delta < 0n ? "red" : "blue"}>{php(delta)}</b>
              </div>
              <a href="#report">View report</a>
            </section>
            {!shown.length && (
              <section className="line">No matching transactions</section>
            )}
            {Array.from(new Set(shown.map((t) => t.effective_date))).map(
              (day) => {
                const items = shown.filter((t) => t.effective_date === day);
                return (
                  <section key={day}>
                    <div className="line">
                      <strong>{day.slice(-2)}</strong>
                      <div className="grow">
                        {dateText(day, { weekday: "long" })}
                        <small>
                          {dateText(day, { month: "long", year: "numeric" })}
                        </small>
                      </div>
                      <b>{php(items.reduce((a, t) => a + value(t), 0n))}</b>
                    </div>
                    {items.map((t) => (
                      <button key={t.id} onClick={() => edit(t)}>
                        <i>{icons[t.category || "Transfer"] || "•"}</i>
                        <span className="grow">
                          {t.category || "Transfer"}
                          <small>
                            {t.kind === "TRANSFER"
                              ? wallets.find((x) => x.id === t.wallet_id)
                                  ?.name +
                                " → " +
                                wallets.find(
                                  (x) => x.id === t.destination_wallet_id,
                                )?.name
                              : t.notes}
                          </small>
                        </span>
                        <b className={value(t) < 0n ? "red" : "blue"}>
                          {php(
                            all && t.kind === "TRANSFER"
                              ? BigInt(t.amount_minor)
                              : value(t),
                          )}
                        </b>
                      </button>
                    ))}
                  </section>
                );
              },
            )}
          </>
        )}
        <small className="demo">Trifold · {status} · Manila</small>
      </main>
      <section id="report">
        <h3>Monthly spending</h3>
        <small>
          {wallet.name} · {month}
        </small>
        <h2>{php(total)}</h2>
        <div className="line">
          Income<b className="blue">{php(income)}</b>
        </div>
        <div className="line">
          Income less expenses<b>{php(income - total)}</b>
        </div>
        {spend.map(({ cat, n }) => (
          <div key={cat}>
            <div className="line">
              {cat}
              <b>{php(n)}</b>
            </div>
            <progress max="100" value={Number((n * 100n) / total)} />
          </div>
        ))}
        <small>Transfers excluded</small>
      </section>
      <nav>
        {navigation.slice(0, 2)}
        <button
          aria-label="New transaction"
          className="fab action"
          onClick={() => edit(null)}
        >
          ＋
        </button>
        {navigation.slice(2)}
      </nav>
      {draft !== undefined && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={(e) => (busy ? e.preventDefault() : open(undefined))}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void write(new FormData(e.currentTarget));
            }}
          >
            <div className="line">
              <button
                type="button"
                aria-label="Close"
                disabled={busy}
                onClick={() => open(undefined)}
              >
                ×
              </button>
              <h3>{draft ? "Edit" : "Add"} transaction</h3>
              <button className="action" disabled={busy}>
                Save
              </button>
            </div>
            <select
              aria-label="Type"
              value={kind}
              onChange={(e) => type(e.target.value)}
            >
              {["EXPENSE", "INCOME", "TRANSFER"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <Amount
              initial={
                draft ? (Number(draft.amount_minor) / 100).toFixed(2) : ""
              }
            />
            <label>
              Wallet
              <select name="wallet" defaultValue={draft?.wallet_id || from}>
                {options}
              </select>
            </label>
            {kind === "TRANSFER" ? (
              <label>
                Destination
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
            ) : (
              <label>
                Category
                <select
                  key={kind}
                  name="category"
                  defaultValue={
                    draft?.kind === kind ? draft.category || "" : ""
                  }
                >
                  {(kind === "EXPENSE" ? expenses : incomes).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            )}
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
            <input
              name="notes"
              aria-label="Note"
              placeholder="Note"
              maxLength={200}
              defaultValue={draft?.notes}
            />
            {notice && <p role="alert">{notice}</p>}
            {draft && (
              <button
                type="button"
                className="red"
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
    </div>
  );
}
