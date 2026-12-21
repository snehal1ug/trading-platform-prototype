interface DataBadgeProps {
  mode?: "simulated" | "live";
  label?: string;
}

/** Explicit provenance label so no screen ever looks like live market data by accident. */
export function DataBadge({ mode = "simulated", label }: DataBadgeProps) {
  const text = label ?? (mode === "simulated" ? "Simulated data" : "Live feed");
  return (
    <span className={`data-badge data-badge--${mode}`}>
      <span className="data-badge__dot" aria-hidden="true" />
      {text}
    </span>
  );
}
