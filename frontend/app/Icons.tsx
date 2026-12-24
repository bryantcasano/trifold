const paths: Record<string, string> = {
  wallet: "M3 7h17v14H3z M3 7V5l14-3v5 M20 12h-6v4h6",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6",
  calendar: "M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4",
  more: "M12 5v.1 M12 12v.1 M12 19v.1",
  Home: "M2 11L12 3l10 8 M5 10v11h5v-7h4v7h5V10",
  Transactions: "M5 3h14v18H5z M9 8h6 M9 12h6 M9 16h4",
  Budgets: "M10 3a9 9 0 1 0 11 11H10z M14 2v8h8a9 9 0 0 0-8-8",
  Account: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21a8 7 0 0 1 16 0z",
  Add: "M12 4v16 M4 12h16",
  "Food & Dining": "M4 3v5q3 6 6 0V3 M7 3v18 M18 21V3q-6 4-4 11h4",
  Transport: "M3 11l3-6h12l3 6v7H3z M3 11h18 M6 18v2 M18 18v2 M7 14h1 M16 14h1",
  Groceries: "M2 9h20l-3 11H5z M6 9l4-6 M18 9l-4-6 M9 13v3 M15 13v3",
  "Bills & Utilities": "M14 2L4 14h7l-1 8 10-13h-7z",
  Shopping: "M4 8h16l1 13H3z M8 10V6a4 4 0 0 1 8 0v4",
  Transfer: "M3 7h17l-4-4 M21 17H4l4 4",
  note: "M4 16L17 3l4 4L8 20l-5 1z",
  close: "M5 5l14 14M19 5L5 19",
  back: "M21 12H3l8-8M3 12l8 8",
};
const colors: Record<string, string> = {
  "Food & Dining": "ef8000",
  Transport: "1677d9",
  Groceries: "e2a200",
  "Bills & Utilities": "8d52ce",
  Entertainment: "e64388",
  Health: "f14c68",
  Housing: "20ad99",
  Shopping: "db4fa7",
  Travel: "258bd9",
  Other: "657385",
  Salary: "13a553",
  Gift: "805bce",
  Interest: "2889cb",
  Transfer: "12ae45",
};
const symbols: Record<string, string> = {
  Entertainment: "🎬",
  Health: "❤️",
  Housing: "🏠",
  Travel: "✈",
  Other: "•••",
  Salary: "💵",
  Gift: "🎁",
  Interest: "%",
};
export function color(name: string) {
  return "#" + (colors[name] || "197bea");
}
export function Icon({ name }: { name: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d={paths[name] || paths.wallet} />
    </svg>
  );
}
export function Badge({ name = "wallet" }: { name?: string }) {
  return (
    <span
      aria-hidden="true"
      className="ico"
      style={{ background: color(name) + "1b", color: color(name) }}
    >
      {symbols[name] || <Icon name={name} />}
    </span>
  );
}
