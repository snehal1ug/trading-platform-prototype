import { expiryAlerts } from "../../lib/optionsMath";

interface ExpiryAlertsCardProps {
  spot: number;
  maxPainStrike: number;
  straddlePremium: number;
  support: number;
  resistance: number;
}

const KIND_META: Record<string, { label: string; icon: string; className: string }> = {
  entry: { label: "Entry", icon: "▲", className: "alert--entry" },
  stop: { label: "Stop loss", icon: "■", className: "alert--stop" },
  warning: { label: "Warning", icon: "!", className: "alert--warning" },
};

export function ExpiryAlertsCard({ spot, maxPainStrike, straddlePremium, support, resistance }: ExpiryAlertsCardProps) {
  const alerts = expiryAlerts({ spot, maxPainStrike, straddlePremium, support, resistance });

  return (
    <section className="card">
      <div className="card__header">
        <div>
          <h2>Entry &amp; Stop-Loss Alerts</h2>
        </div>
      </div>

      <ul className="alert-list">
        {alerts.map((alert) => {
          const meta = KIND_META[alert.kind];
          return (
            <li key={alert.title} className={`alert-row ${meta.className}`}>
              <span className="alert-row__icon" aria-hidden="true">
                {meta.icon}
              </span>
              <span className="alert-row__body">
                <span className="alert-row__tag">{meta.label}</span>
                <strong>{alert.title}</strong>
                <span>{alert.detail}</span>
              </span>
            </li>
          );
        })}
      </ul>

    </section>
  );
}
