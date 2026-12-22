import { formatINR, formatWhole } from "../../lib/format";
import { decayCurve } from "../../lib/optionsMath";

interface TimeDecaySellerCardProps {
  startPremium: number;
  daysToExpiry: number;
  atmStrike: number;
  spot: number;
}

export function TimeDecaySellerCard({ startPremium, daysToExpiry, atmStrike, spot }: TimeDecaySellerCardProps) {
  const dte = Math.max(daysToExpiry, 0.25);
  const points = decayCurve(startPremium, dte, 6);
  const finalPoint = points[points.length - 1];

  return (
    <section className="card card--decay">
      <div className="card__header">
        <div>
          <h2>Time-Decay Seller View</h2>
        </div>
      </div>

      <div className="decay-layout">
        <div className="decay-list">
          {points.map((point) => {
            const width = startPremium > 0 ? Math.max(2, (point.estPremium / startPremium) * 100) : 0;
            return (
              <div key={point.label} className="decay-row">
                <span className="decay-row__label">{point.label}</span>
                <div className="decay-row__track" aria-hidden="true">
                  <div className="decay-row__fill" style={{ width: `${width}%` }} />
                </div>
                <span className="decay-row__value">{formatINR(point.estPremium)}</span>
                <span className="decay-row__pct text-down">−{point.decayFromStartPct.toFixed(1)}%</span>
              </div>
            );
          })}
        </div>

        <div className="decay-summary">
          <span className="pill pill--up">
            Max profit ≈ {formatINR(startPremium - finalPoint.estPremium)} (if pinned at {formatWhole(atmStrike)})
          </span>
          <span className="stat-hint">
            If spot pins at {formatWhole(atmStrike)} (now {formatINR(spot)}), both legs expire worthless and the full
            premium is retained. Directional moves beyond the breakeven band create losses.
          </span>
        </div>
      </div>
    </section>
  );
}
