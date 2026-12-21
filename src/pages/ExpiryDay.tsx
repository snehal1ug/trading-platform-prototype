import { maxPain, pcr, pivots } from "../lib/optionsMath";

const SAMPLE_CHAIN = [
  { symbol: "NIFTY", expiry: "2026-12-25", strike: 22400, type: "CE" as const, lastPrice: 120, oi: 1500000, oiChange: 45000, iv: 14.5, delta: 0.55, gamma: 0.008, theta: -12, vega: 9, ltpChange: 8 },
  { symbol: "NIFTY", expiry: "2026-12-25", strike: 22500, type: "CE" as const, lastPrice: 85, oi: 2100000, oiChange: 120000, iv: 14.2, delta: 0.45, gamma: 0.009, theta: -13, vega: 8, ltpChange: 6 },
  { symbol: "NIFTY", expiry: "2026-12-25", strike: 22400, type: "PE" as const, lastPrice: 95, oi: 1800000, oiChange: 60000, iv: 14.3, delta: -0.5, gamma: 0.008, theta: -11, vega: 9, ltpChange: -5 },
  { symbol: "NIFTY", expiry: "2026-12-25", strike: 22500, type: "PE" as const, lastPrice: 130, oi: 1700000, oiChange: 30000, iv: 14.6, delta: -0.55, gamma: 0.009, theta: -12, vega: 8, ltpChange: -7 },
];

export default function ExpiryDay() {
  const strike = maxPain(SAMPLE_CHAIN);
  const ratio = pcr(SAMPLE_CHAIN);
  const pv = pivots(22520, 22380, 22450);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-slate-100">Expiry Day — Max Pain</h1>
      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <div className="text-xs text-slate-500 uppercase tracking-wider">Max Pain Strike</div>
            <div className="text-2xl font-mono text-violet-300">{strike.toLocaleString()}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500 uppercase tracking-wider">Put / Call OI</div>
            <div className="text-2xl font-mono text-slate-200">{ratio.toFixed(2)}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500 uppercase tracking-wider">Pivot (P)</div>
            <div className="text-2xl font-mono text-slate-200">{pv.p.toFixed(2)}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500 uppercase tracking-wider">R1 / S1</div>
            <div className="text-sm font-mono text-slate-400">{pv.r1.toFixed(2)} / {pv.s1.toFixed(2)}</div>
          </div>
        </div>
        <div className="mt-4 text-xs text-slate-500">
          Simulated NIFTY chain (22400/22500 CE/PE). Max Pain auto-corrects on OI shift.
        </div>
      </div>
    </div>
  );
}
