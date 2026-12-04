// Generates the fictional demo statement. All merchants and amounts are synthetic.
import fs from "node:fs";
const rows = [];
const add = (d, desc, amt, cur) => rows.push([d, desc, amt.toFixed(2), cur]);
const mdate = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
// Monthly with a price increase on the latest charge
for (let m = 1; m <= 10; m++) add(mdate(2026, m, 5), "STREAMFLIX.COM 800-555-0101 CA", m === 10 ? -17.99 : -15.49, "USD");
// Monthly fixed
for (let m = 1; m <= 10; m++) add(mdate(2026, m, 12), `PULSEFIT GYM #${4000 + m}`, -29.99, "USD");
// Annual, two observations
add("2025-03-12", "CLOUDNOTES ANNUAL PLAN", -59.99, "USD");
add("2026-03-12", "CLOUDNOTES ANNUAL PLAN", -59.99, "USD");
// Weekly
for (let w = 0; w < 10; w++) { const d = new Date(Date.UTC(2026, 7, 3 + 7 * w)); add(d.toISOString().slice(0, 10), "SQ *BREWHOUSE COFFEE CLUB", -4.5, "USD"); }
// Quarterly
for (const [m, d] of [[1, 15], [4, 15], [7, 15], [10, 15]]) add(mdate(2026, m, d), "SNACKCRATE QUARTERLY BOX", -39.0, "USD");
// Variable utility (needs review, not high confidence)
[62.1, 71.4, 88.0, 66.9, 79.2].forEach((a, i) => add(mdate(2026, 5 + i, 20), "CITY POWER & LIGHT", -a, "USD"));
// Same merchant, two currencies (must not merge)
for (let m = 6; m <= 9; m++) add(mdate(2026, m, 2), "TRAVELPASS PREMIUM", -9.99, "USD");
add("2026-08-18", "TRAVELPASS PREMIUM", -12.5, "EUR");
// One-off purchases / noise
add("2026-02-14", "BIG SHOP ELECTRONICS", -249.99, "USD");
add("2026-04-09", "FRESHMART GROCERY", -54.32, "USD");
add("2026-04-23", "FRESHMART GROCERY", -121.07, "USD");
add("2026-05-30", "FRESHMART GROCERY", -33.8, "USD");
add("2026-06-03", "PULSEFIT GYM REFUND", 29.99, "USD");
for (let m = 1; m <= 10; m++) add(mdate(2026, m, 28), "ACME PAYROLL DEPOSIT", 3200.0, "USD");
add("2026-03-09", "\"Smith, Jones & Co Legal\"".replace(/"/g, ""), -150.0, "USD");
rows.sort((a, b) => a[0].localeCompare(b[0]));
const esc = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const lines = ["Date,Description,Amount,Currency", ...rows.map((r) => r.map(esc).join(","))];
// a duplicate row
lines.push(lines[5]);
fs.mkdirSync("public", { recursive: true });
fs.writeFileSync("public/sample-statement.csv", lines.join("\n") + "\n");
console.log(lines.length - 1, "rows");
