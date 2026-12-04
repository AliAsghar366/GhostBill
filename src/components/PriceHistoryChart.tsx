import { fmtDate, fmtMoney } from "@/lib/money";

/** Dependency-free SVG line chart with a text/table alternative. */
export function PriceHistoryChart({ points, currency }: { points: { date: string; amount: number }[]; currency: string }) {
  if (points.length < 2) return <p className="text-sm text-muted">Not enough charges to chart.</p>;
  const W = 480, H = 160, P = 24;
  const min = Math.min(...points.map((p) => p.amount)), max = Math.max(...points.map((p) => p.amount));
  const span = max - min || 1;
  const x = (i: number) => P + (i * (W - 2 * P)) / (points.length - 1);
  const y = (v: number) => H - P - ((v - min) / span) * (H - 2 * P);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.amount).toFixed(1)}`).join(" ");
  const first = points[0], last = points[points.length - 1];
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Charge amounts from ${fmtDate(first.date)} (${fmtMoney(first.amount, currency)}) to ${fmtDate(last.date)} (${fmtMoney(last.amount, currency)})`} className="w-full">
        <line x1={P} x2={W - P} y1={H - P} y2={H - P} stroke="#293449" />
        <path d={d} fill="none" stroke="#8b7cff" strokeWidth="2" />
        {points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.amount)} r="3.5" fill="#8b7cff"><title>{`${fmtDate(p.date)}: ${fmtMoney(p.amount, currency)}`}</title></circle>)}
        <text x={P} y={12} fill="#94a3b8" fontSize="11">{fmtMoney(max, currency)}</text>
        <text x={P} y={H - 8} fill="#94a3b8" fontSize="11">{fmtMoney(min, currency)}</text>
      </svg>
      <figcaption className="mt-2 text-xs text-muted">{points.length} charges, from {fmtMoney(first.amount, currency)} to {fmtMoney(last.amount, currency)} (lowest {fmtMoney(min, currency)}, highest {fmtMoney(max, currency)}).</figcaption>
    </figure>
  );
}
