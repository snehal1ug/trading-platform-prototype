const INDICES = [
  { label: "NIFTY 50", value: "NIFTY" },
  { label: "BANKNIFTY", value: "BANKNIFTY" },
  { label: "FINNIFTY", value: "FINNIFTY" },
  { label: "MIDCPNIFTY", value: "MIDCPNIFTY" },
  { label: "SENSEX", value: "SENSEX" },
];

export default function IndexDropdown() {
  return (
    <div className="relative inline-block w-48">
      <button className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-slate-700 bg-slate-800/50 text-sm text-slate-200 hover:bg-slate-800 transition">
        <span>NIFTY 50</span>
        <span className="text-slate-500">▾</span>
      </button>
      <div className="absolute z-20 mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 shadow-lg py-1">
        {INDICES.map((idx) => (
          <button
            key={idx.value}
            onClick={() => {}}
            className="w-full flex items-center justify-between px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 hover:text-violet-300 transition"
          >
            {idx.label}
            <span className="text-slate-500 text-[10px]">—</span>
          </button>
        ))}
      </div>
    </div>
  );
}
