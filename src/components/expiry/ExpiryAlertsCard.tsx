import { formatINR } from "../../lib/format";
import { expiryAlerts } from "../../lib/optionsMath";
import { DataBadge } from "../system/DataBadge";
import { FormulaNote } from "../system/FormulaNote";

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
          <p className="card__subtitle">Levels derived from the expected-move band, S1/R1 and max pain.</p>
        </div>
        <DataBadge />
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

      <FormulaNote
        label="Formula"
        formula="Expected band = spot ± straddle premium · Seller stop = S1 / R1 breach · Warning = |spot − max pain| ÷ max pain"
        inputs={`Spot ${formatINR(spot)} · Straddle ${formatINR(straddlePremium)} · Max pain ${formatINR(
          maxPainStrike,
        )} · S1 ${formatINR(support)} · R1 ${formatINR(resistance)}`}
      />
    </section>
  );
}
