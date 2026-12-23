import { useEffect, useRef, useState } from "react";
import { NAV_SECTIONS, type PageId } from "../../data/navigation";
import { resetAllCardLayouts } from "../../lib/cardLayout";
import { pushEscapeHandler } from "../../lib/escapeStack";
import { postKillSwitch, postSessionLock } from "../../lib/api";
import { useTradingStore } from "../../store/useTradingStore";

interface SidebarProps {
  activePage: PageId;
  open: boolean;
  onNavigate: (page: PageId) => void;
  onClose: () => void;
}

function NavIcon({ name }: { name: string }) {
  const common = {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (name) {
    case "bolt":
      return (
        <svg {...common}>
          <path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" />
        </svg>
      );
    case "grid":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "radar":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <path d="M12 12 18 6" />
          <circle cx="12" cy="12" r="1" fill="currentColor" />
        </svg>
      );
    case "table":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M3 10h18M9 4v16" />
        </svg>
      );
    case "news":
      return (
        <svg {...common}>
          <rect x="4" y="4" width="16" height="16" rx="2" />
          <path d="M8 9h8M8 13h8M8 17h5" />
        </svg>
      );
    case "plug":
      return (
        <svg {...common}>
          <path d="M9 3v5M15 3v5M7 8h10v4a5 5 0 0 1-10 0V8ZM12 17v4" />
        </svg>
      );
    case "bot":
      return (
        <svg {...common}>
          <rect x="5" y="8" width="14" height="11" rx="2" />
          <path d="M12 4v4M9 13h.01M15 13h.01" />
        </svg>
      );
    case "book":
      return (
        <svg {...common}>
          <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4Z" />
          <path d="M8 20a3 3 0 0 1-3-3" />
        </svg>
      );
    case "database":
      return (
        <svg {...common}>
          <ellipse cx="12" cy="5" rx="8" ry="3" />
          <path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
        </svg>
      );
    case "flask":
      return (
        <svg {...common}>
          <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3" />
        </svg>
      );
    case "shield":
      return (
        <svg {...common}>
          <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3Z" />
        </svg>
      );
    default:
      return null;
  }
}

export function Sidebar({ activePage, open, onNavigate, onClose }: SidebarProps) {
  const killSwitch = useTradingStore((state) => state.killSwitch);
  const setKillSwitch = useTradingStore((state) => state.setKillSwitch);
  const sessionLocked = useTradingStore((state) => state.sessionLocked);
  const setSessionLocked = useTradingStore((state) => state.setSessionLocked);

  const [killConfirm, setKillConfirm] = useState<"activate" | "release" | null>(null);
  const [layoutResetNotice, setLayoutResetNotice] = useState(false);
  const layoutNoticeTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (layoutNoticeTimer.current !== null) window.clearTimeout(layoutNoticeTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!killConfirm) return;
    return pushEscapeHandler(() => setKillConfirm(null));
  }, [killConfirm]);

  const handleKillSwitch = () => {
    setKillConfirm(killSwitch ? "release" : "activate");
  };

  const confirmKillSwitch = () => {
    if (!killConfirm) return;
    const next = killConfirm === "activate";
    setKillConfirm(null);
    setKillSwitch(next);
    void postKillSwitch(next).catch(() => {
      /* Backend offline: local state still toggled. */
    });
  };

  const handleResetLayout = () => {
    resetAllCardLayouts();
    setLayoutResetNotice(true);
    if (layoutNoticeTimer.current !== null) window.clearTimeout(layoutNoticeTimer.current);
    layoutNoticeTimer.current = window.setTimeout(() => setLayoutResetNotice(false), 1400);
  };

  const handleSessionLock = () => {
    const next = !sessionLocked;
    setSessionLocked(next);
    void postSessionLock(next).catch(() => {
      /* Backend offline: local state still toggled. */
    });
  };

  return (
    <aside className={`sidebar${open ? " sidebar--open" : ""}`} aria-label="Primary navigation">
      <div className="sidebar__brand">
        <div className="sidebar__logo" aria-hidden="true">
          TP
        </div>
        <div>
          <div className="sidebar__title">Trading Platform</div>
          <div className="sidebar__subtitle">F&amp;O prototype</div>
        </div>
        <button type="button" className="icon-button sidebar__close" onClick={onClose} aria-label="Close navigation">
          ✕
        </button>
      </div>

      <nav className="sidebar__nav">
        {NAV_SECTIONS.map((section) => (
          <div key={section.title} className="sidebar__section">
            <div className="sidebar__section-title">{section.title}</div>
            {section.items.map((item) => {
              const active = item.id === activePage;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item${active ? " nav-item--active" : ""}`}
                  onClick={() => onNavigate(item.id)}
                  aria-current={active ? "page" : undefined}
                  title={item.hint}
                >
                  <span className="nav-item__icon">
                    <NavIcon name={item.icon} />
                  </span>
                  <span className="nav-item__label">{item.label}</span>
                  {active ? <span className="nav-item__dot" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="sidebar__footer">
        {killConfirm ? (
          <div className="sidebar__confirm" role="alertdialog" aria-label="Confirm kill switch">
            <p className="sidebar__confirm-text">
              {killConfirm === "activate"
                ? "Halt AI agent and paper auto-trading now?"
                : "Release kill switch and resume paper trading?"}
            </p>
            <div className="sidebar__confirm-actions">
              <button
                type="button"
                className="sidebar__confirm-btn sidebar__confirm-btn--danger"
                onClick={confirmKillSwitch}
              >
                {killConfirm === "activate" ? "Yes, halt" : "Yes, release"}
              </button>
              <button
                type="button"
                className="sidebar__confirm-btn"
                onClick={() => setKillConfirm(null)}
                autoFocus
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}
        <div className="sidebar__utility">
          <button
            type="button"
            className={`kill-btn sidebar__action${killSwitch ? " kill-btn--active" : ""}`}
            onClick={handleKillSwitch}
            title={killSwitch ? "Kill switch active — click to release" : "Stop AI agent and paper auto-trading"}
          >
            <span className="kill-btn__dot" aria-hidden="true" />
            <span>{killSwitch ? "Kill switch ON" : "Kill switch"}</span>
          </button>
          <button
            type="button"
            className={`sidebar__action sidebar-lock${sessionLocked ? " sidebar-lock--locked" : ""}`}
            onClick={handleSessionLock}
            aria-label={sessionLocked ? "Session locked — unlock session" : "Paper only — lock session"}
            title={
              sessionLocked
                ? "Session locked — click to unlock (paper trading only)"
                : "Paper trading only, live orders locked — click to lock session"
            }
          >
            <span className="sidebar-lock__icon" aria-hidden="true">
              {sessionLocked ? "🔒" : "🔓"}
            </span>
            <span>{sessionLocked ? "Live Locked" : "Paper Only"}</span>
          </button>
        </div>
        <button
          type="button"
          className="sidebar__reset"
          onClick={handleResetLayout}
          title="Reset card layout — restore all minimized and maximized cards"
          aria-label="Reset card layout"
        >
          <span aria-hidden="true">↺</span>
          <span>{layoutResetNotice ? "Layout reset" : "Reset layout"}</span>
        </button>
        <p className="sidebar__legal">Prototype · Not financial advice</p>
      </div>
    </aside>
  );
}
