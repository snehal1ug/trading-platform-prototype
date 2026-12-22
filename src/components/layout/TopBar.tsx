import { NAV_SECTIONS, PAGE_META } from "../../data/navigation";
import { postKillSwitch, postSessionLock } from "../../lib/api";
import { formatINR, formatSignedPct } from "../../lib/format";
import { useMarketStore } from "../../store/useMarketStore";
import { useTradingStore } from "../../store/useTradingStore";
import { ALL_INSTRUMENTS, getIndexById, indexChangePct } from "../../data/indices";
import { IndexDropdown } from "../market/IndexDropdown";
import { DataBadge } from "../system/DataBadge";

export function TopBar() {
  const activePage = useMarketStore((state) => state.activePage);
  const selectedIndexId = useMarketStore((state) => state.selectedIndexId);
  const setIndex = useMarketStore((state) => state.setIndex);
  const setSidebarOpen = useMarketStore((state) => state.setSidebarOpen);
  const sidebarOpen = useMarketStore((state) => state.sidebarOpen);

  const killSwitch = useTradingStore((state) => state.killSwitch);
  const setKillSwitch = useTradingStore((state) => state.setKillSwitch);
  const sessionLocked = useTradingStore((state) => state.sessionLocked);
  const setSessionLocked = useTradingStore((state) => state.setSessionLocked);

  const index = getIndexById(selectedIndexId);
  const changePct = indexChangePct(index);
  const meta = PAGE_META[activePage];
  // Expiry Day hosts its instrument selector inside its unified compact control bar.
  const showInstrumentRow = activePage !== "expiry";

  const handleKillSwitch = () => {
    let next: boolean | null = null;
    if (killSwitch) {
      if (window.confirm("Release KILL SWITCH and re-enable the AI agent and paper trading?")) next = false;
    } else if (window.confirm("Activate KILL SWITCH? This stops the AI agent and paper auto-trading immediately.")) {
      next = true;
    }
    if (next === null) return;
    setKillSwitch(next);
    void postKillSwitch(next).catch(() => {
      /* Backend offline: local state still toggled. */
    });
  };

  const handleSessionLock = () => {
    const next = !sessionLocked;
    setSessionLocked(next);
    void postSessionLock(next).catch(() => {
      /* Backend offline: local state still toggled. */
    });
  };

  return (
    <header className="topbar">
      <div className="topbar__row">
        <button
          type="button"
          className="icon-button topbar__menu"
          onClick={() => setSidebarOpen(!sidebarOpen)}
          aria-label="Open navigation"
          aria-expanded={sidebarOpen}
        >
          ☰
        </button>
        <div className="topbar__title-wrap">
          <span className="topbar__title">{meta.title}</span>
          <span className="topbar__crumb">Prototype · Paper only</span>
        </div>
        <div className="topbar__spacer" />
        <DataBadge />
        <div className="topbar__quote" title="Simulated quote">
          <span className="topbar__quote-name">{index.shortName}</span>
          <span>{formatINR(index.spot)}</span>
          <span className={changePct >= 0 ? "text-up" : "text-down"}>{formatSignedPct(changePct)}</span>
        </div>
        <button
          type="button"
          className={`kill-btn${killSwitch ? " kill-btn--active" : ""}`}
          onClick={handleKillSwitch}
          title={killSwitch ? "Kill switch active — click to release" : "Stop AI agent and paper auto-trading"}
        >
          <span className="kill-btn__dot" aria-hidden="true" />
          {killSwitch ? "Kill switch ON" : "Kill switch"}
        </button>
        <button
          type="button"
          className="icon-button"
          onClick={handleSessionLock}
          aria-label={sessionLocked ? "Unlock session" : "Lock session"}
          title={sessionLocked ? "Unlock session" : "Lock session"}
        >
          {sessionLocked ? "🔒" : "🔓"}
        </button>
      </div>
      {showInstrumentRow ? (
        <div className="topbar__row topbar__row--index">
          <IndexDropdown indices={ALL_INSTRUMENTS} selectedId={selectedIndexId} onSelect={setIndex} />
        </div>
      ) : null}
      <span className="sr-only" aria-live="polite">
        {NAV_SECTIONS.length} navigation sections available.
      </span>
    </header>
  );
}
