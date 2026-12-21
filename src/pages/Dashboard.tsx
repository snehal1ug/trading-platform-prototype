const QUICK_LINKS = [
  { label: "OI Radar", path: "/oi-radar" },
  { label: "Expiry Day", path: "/expiry-day" },
  { label: "Backtest", path: "/backtest" },
  { label: "Trade Logs", path: "/trade-logs" },
];

export default function Dashboard() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-100 mb-2">Dashboard</h1>
        <p className="text-sm text-slate-400">Indian F&O — simulated/paper mode. Connect a broker for live feeds.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {QUICK_LINKS.map((link) => (
          <a
            key={link.path}
            href={link.path}
            className="card flex items-center justify-between group hover:border-violet-500/50 transition"
          >
            <span className="text-sm font-medium text-slate-300 group-hover:text-slate-100">{link.label}</span>
            <span className="w-6 h-6 rounded-full border border-slate-700 flex items-center justify-center text-[10px] text-slate-500 group-hover:text-violet-300 transition">
              →
            </span>
          </a>
        ))}
      </div>
      <div className="card">
        <h2 className="text-sm font-semibold text-slate-300 mb-3">Market status</h2>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
          <span className="text-sm text-emerald-400">Market closed (paper mode)</span>
        </div>
      </div>
    </div>
  );
}
