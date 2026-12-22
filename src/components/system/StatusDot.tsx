import { useEffect, useState } from "react";
import { useLiveFeedStore } from "../../store/useLiveFeedStore";

const AUTO_COLLAPSE_MS = 4500;

/**
 * Compact feed-status indicator for page headers.
 * - Simulated: small amber dot with a brief "Simulated data" label that
 *   collapses to just the dot on click or after a few seconds.
 * - Live: emerald dot with a persistent "Live data" label.
 * Keeps the `.data-badge` contract so provenance validation stays honest even
 * when the label is visually collapsed (the text remains for screen readers).
 */
export function StatusDot() {
  const live = useLiveFeedStore((state) => state.live);
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    setExpanded(true);
    if (live) return;
    const timer = window.setTimeout(() => setExpanded(false), AUTO_COLLAPSE_MS);
    return () => window.clearTimeout(timer);
  }, [live]);

  const collapsed = !live && !expanded;
  const title = live ? "Live data" : "Simulated data — click to dismiss";
  const label = live ? "Live data" : "Simulated data";

  return (
    <button
      type="button"
      className={`data-badge data-badge--status data-badge--${live ? "live" : "simulated"}${
        collapsed ? " data-badge--collapsed" : ""
      }`}
      onClick={() => {
        if (!live) setExpanded((value) => !value);
      }}
      title={title}
      aria-label={title}
      aria-pressed={live ? undefined : !collapsed}
    >
      <span className="data-badge__dot" aria-hidden="true" />
      {collapsed ? <span className="sr-only">{label}</span> : <span>{label}</span>}
    </button>
  );
}
