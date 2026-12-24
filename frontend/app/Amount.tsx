"use client";
import { useState } from "react";
export function minor(s: string) {
  const [a, b = ""] = s.split(".");
  return BigInt(a) * 100n + BigInt(b.padEnd(2, "0"));
}
function decimal(v: bigint) {
  return String(v / 100n) + "." + String(v % 100n).padStart(2, "0");
}
export default function Amount({
  initial,
  busy,
  expense,
}: {
  initial: string;
  busy: boolean;
  expense: boolean;
}) {
  const [text, set] = useState(initial),
    [left, hold] = useState(0n),
    [op, operator] = useState(""),
    [error, warn] = useState("");
  function key(v: string) {
    warn("");
    if (v === "C") {
      set("");
      operator("");
      return;
    }
    if (v === "⌫") {
      set(text.slice(0, -1));
      return;
    }
    if ("×÷+−=".includes(v)) {
      if (!text || text.endsWith(".")) {
        warn("Enter an amount first.");
        return;
      }
      const b = minor(text);
      if (op === "÷" && !b) {
        warn("Cannot divide by zero.");
        return;
      }
      const n =
        op === "+"
          ? left + b
          : op === "−"
            ? left - b
            : op === "×"
              ? (left * b + 50n) / 100n
              : op === "÷"
                ? (left * 100n + b / 2n) / b
                : b;
      if (n < 0n || n > 999999999999n) {
        warn("Result outside amount range.");
        return;
      }
      hold(n);
      operator(v === "=" ? "" : v);
      set(v === "=" ? decimal(n) : "");
      return;
    }
    const next = !text && v === "." ? "0." : text + v;
    if (/^\d{0,10}(\.\d{0,2})?$/.test(next)) set(next);
  }
  return (
    <>
      <div className="pair">
        <span>
          {op
            ? decimal(left) + " " + op + "   ·   Press = before saving"
            : "PHP"}
        </span>
        <input
          id="amount"
          className={expense ? "red" : "blue"}
          aria-label="Amount in PHP"
          inputMode="decimal"
          name="amount"
          placeholder="0.00"
          required
          pattern={op ? "a^" : "[0-9]{1,10}([.][0-9]{1,2})?"}
          title={
            op
              ? "Finish the calculation with ="
              : "Use up to two decimal places"
          }
          value={text}
          onChange={(e) => {
            if (/^\d{0,10}(\.\d{0,2})?$/.test(e.target.value))
              set(e.target.value);
          }}
        />
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="pad">
        {[..."789÷456×123−.0⌫+C="].map((v) => (
          <button type="button" key={v} onClick={() => key(v)}>
            {v}
          </button>
        ))}
        <button disabled={busy} className="primary" aria-label="Confirm">
          ✓
        </button>
      </div>
    </>
  );
}
