const NAV: { path: string; label: string }[] = [
  { path: "/", label: "Dashboard" },
  { path: "/oi-radar", label: "OI Radar" },
  { path: "/expiry-day", label: "Expiry Day" },
  { path: "/straddle-strangle", label: "Straddle / Strangle" },
  { path: "/greeks", label: "Greeks" },
  { path: "/pivot-chart", label: "Pivot Chart" },
  { path: "/risk-reward", label: "Risk : Reward" },
  { path: "/heatmap", label: "Heatmap" },
  { path: "/bulls-bears", label: "Bulls vs Bears" },
  { path: "/indices", label: "Indices" },
  { path: "/news", label: "News" },
  { path: "/ai-agent", label: "AI Agent" },
  { path: "/pine-scripts", label: "Pine Scripts" },
  { path: "/paper-trading", label: "Paper Trading" },
  { path: "/trade-logs", label: "Trade Logs" },
  { path: "/backtest", label: "Backtest" },
  { path: "/broker-connect", label: "Broker Connect" },
  { path: "/settings", label: "Settings" },
];

export default function Sidebar({
  activeRoute,
  onSelect,
}: {
  activeRoute: string;
  onSelect: (route: string) => void;
}) {
  return (
    <aside className="w-64 flex-shrink-0 border-r border-slate-800 bg-slate-900 p-4">
      <div className="mb-6 flex items-center gap-2">
        <div className="w-8 h-8 rounded bg-violet-500 flex items-center justify-center text-violet-900 font-bold text-xs">
          T
        </div>
        <span className="font-semibold text-slate-200 tracking-tight">Trading</span>
      </div>
      <nav className="space-y-1">
        {NAV.map((item) => {
          const active = activeRoute === item.path ||
            (item.path !== "/" && activeRoute.startsWith(item.path));
          return (
            <button
              key={item.path}
              onClick={() => onSelect(item.path)}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition ${
                active
                  ? "bg-violet-500/20 text-violet-300 border border-violet-500/30"
                  : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
      <div className="mt-8 pt-4 border-t border-slate-800">
        <div className="p-3 rounded-xl border border-slate-800 bg-slate-800/40 text-xs text-slate-400 leading-relaxed">
          Broker: <span className="text-slate-300">Zerodha</span><br />
          Mode: <span className="text-emerald-400 font-mono">Paper / Read-only</span>
        </div>
      </div>
    </aside>
  );
}
