export default function Header({ title }: { title: string }) {
  return (
    <header className="h-16 border-b border-slate-800 bg-slate-900/80 backdrop-blur flex items-center justify-between px-6 shrink-0 z-10">
      <div className="flex items-center gap-2">
        <div className="w-5 h-5 rounded bg-violet-500 flex items-center justify-center text-violet-900 font-bold text-[10px]">
          T
        </div>
        <span className="font-semibold text-slate-200 tracking-tight">Trading Platform Prototype</span>
      </div>
      <div className="flex items-center gap-3">
        <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 border border-slate-700 text-slate-400">
          NIFTY 22,450.00
        </span>
        <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
          <span className="text-xs text-slate-500">AI Agent</span>
          <button className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300 transition">
            ✦
          </button>
        </div>
      </div>
    </header>
  );
}
