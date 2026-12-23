import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  CARD_LAYOUT_RESET_EVENT,
  CARD_LAYOUT_STORAGE_KEY,
  DEFAULT_CARD_LAYOUT,
  readCardLayout,
  writeCardLayout,
  type CardLayoutState,
} from "../../lib/cardLayout";
import { pushEscapeHandler } from "../../lib/escapeStack";

interface ExpandableCardProps {
  title: string;
  children: ReactNode;
  /** Stable persistence key; defaults to a slug of the title. */
  cardId?: string;
  className?: string;
  bodyClassName?: string;
  /** Show a "Jump to ATM" shortcut in the header while maximized. */
  jumpToAtm?: boolean;
  onMaximizedChange?: (maximized: boolean) => void;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/**
 * Expiry Day desk card with hover-revealed minimize/maximize controls.
 * Minimize collapses the body to the title bar; maximize opens a full-screen
 * overlay so dense tables can use the whole viewport. Escape restores it.
 * Minimized/maximized state persists per card in localStorage.
 */
export function ExpandableCard({
  title,
  children,
  cardId,
  className,
  bodyClassName,
  jumpToAtm = false,
  onMaximizedChange,
}: ExpandableCardProps) {
  const storageId = cardId ?? slugify(title);
  const [layout, setLayout] = useState<CardLayoutState>(() => readCardLayout(storageId));
  const headingId = useId();
  const bodyId = useId();
  const bodyRef = useRef<HTMLDivElement>(null);
  const { minimized, maximized } = layout;

  const updateLayout = useCallback(
    (patch: Partial<CardLayoutState>) => {
      setLayout((previous) => {
        const next = { ...previous, ...patch };
        writeCardLayout(storageId, next);
        return next;
      });
    },
    [storageId],
  );

  useEffect(() => {
    const handleReset = () => setLayout({ ...DEFAULT_CARD_LAYOUT });
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === CARD_LAYOUT_STORAGE_KEY) {
        setLayout(readCardLayout(storageId));
      }
    };
    window.addEventListener(CARD_LAYOUT_RESET_EVENT, handleReset);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(CARD_LAYOUT_RESET_EVENT, handleReset);
      window.removeEventListener("storage", handleStorage);
    };
  }, [storageId]);

  useEffect(() => {
    onMaximizedChange?.(maximized);
  }, [maximized, onMaximizedChange]);

  useEffect(() => {
    if (!maximized) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const releaseEscape = pushEscapeHandler(() => {
      updateLayout({ maximized: false });
    });

    return () => {
      releaseEscape();
      document.body.style.overflow = previousOverflow;
    };
  }, [maximized, updateLayout]);

  const handleJumpToAtm = () => {
    const body = bodyRef.current;
    const atmRow = body?.querySelector<HTMLElement>(".row-atm");
    if (!body || !atmRow) return;
    atmRow.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  const classes = [
    "card",
    "card--controlled",
    className,
    minimized ? "card--minimized" : "",
    maximized ? "card--maximized" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      {maximized ? (
        <div
          className="card-backdrop"
          aria-hidden="true"
          onClick={() => updateLayout({ maximized: false })}
        />
      ) : null}
      <section
        className={classes}
        aria-labelledby={headingId}
        role={maximized ? "dialog" : undefined}
        aria-modal={maximized ? true : undefined}
        data-card-id={storageId}
      >
        <div className="card__header">
          <div className="card__title">
            <h2 id={headingId}>{title}</h2>
          </div>
          <div className="card__header-actions">
            {maximized && jumpToAtm ? (
              <button type="button" className="card__jump-atm" onClick={handleJumpToAtm} title="Jump to ATM strike row">
                Jump to ATM
              </button>
            ) : null}
            <div className="card__controls" role="group" aria-label={`${title} controls`}>
              <button
                type="button"
                className="card__control"
                onClick={() => {
                  updateLayout({ minimized: !minimized, maximized: false });
                }}
                title={minimized ? "Expand" : "Minimize"}
                aria-label={minimized ? "Expand" : "Minimize"}
                aria-expanded={!minimized}
                aria-controls={bodyId}
              >
                <span aria-hidden="true">{minimized ? "+" : "−"}</span>
              </button>
              <button
                type="button"
                className="card__control"
                onClick={() => {
                  updateLayout({ minimized: false, maximized: !maximized });
                }}
                title={maximized ? "Restore" : "Maximize"}
                aria-label={maximized ? "Restore" : "Maximize"}
                aria-pressed={maximized}
                aria-haspopup="dialog"
              >
                <span aria-hidden="true">{maximized ? "⤡" : "⤢"}</span>
              </button>
            </div>
          </div>
        </div>
        <div id={bodyId} ref={bodyRef} className={bodyClassName ? `card__body ${bodyClassName}` : "card__body"}>
          {children}
        </div>
      </section>
    </>
  );
}
