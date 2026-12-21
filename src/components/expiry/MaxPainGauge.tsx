import { formatCompact, formatINR, formatSignedPct } from "../../lib/format";
import { painAt } from "../../lib/optionsMath";
import type { OptionChain } from "../../types/options";
import { DataBadge } from "../system/DataBadge";

interface MaxPainGaugeProps {
  chain: OptionChain;
  spot: number;
  maxPainStrike: number;
  pcrValue: number;
}

function pcrLabel(value: number): string {
  if (value >= 1.15) return "Put OI dominates";
  if (value <= 0.85) return "Call OI dominates";
  return "Balanced OI";
}

export function MaxPainGauge({ chain, spot, maxPainStrike, pcrValue }: MaxPainGaugeProps) {
  if (!chain.length) {
    return (
      <section className="card card--wide">
        <div className="card__header">
          <h2>Max Pain</h2>
          <DataBadge />
        </div>
        <div className="empty-state">No option chain rows available for this expiry.</div>
      </section>
    );
  }

  const atmRow = chain.reduce((best, row) =>
    Math.abs(row.strike - spot) < Math.abs(best.strike - spot) ? row : best,
  );
  const painAtMax = painAt(chain, maxPainStrike);
  const painAtAtm = painAt(chain, atmRow.strike);
  const gapPct = maxPainStrike ? ((spot - maxPainStrike) / maxPainStrike) * 100 : 0;
  const above = spot >= maxPainStrike;

  // Marker sits at max pain (centre) and moves within ±2% of it.
  const span = 0.02;
  const raw = ((spot - maxPainStrike) / maxPainStrike) / span; // -1..1
  const markerPct = Math.max(0, Math.min(100, 50 + raw * 50));

  const totalPutOI = chain.reduce((sum, row) => sum + row.putOI, 0);
  const totalCallOI = chain.reduce((sum, row) => sum + row.callOI, 0);
  const painReduction = painAtAtm > 0 ? Math.max(0, ((painAtAtm - painAtMax) / painAtAtm) * 100) : 0;

  return (
    <section className="card card--wide">
      <div className="card__header">
        <div>
          <h2>Max Pain</h2>
          <p className="card__subtitle">Strike with the lowest total option-writer payout at expiry.</p>
        </div>
        <DataBadge />
      </div>

      <div className="maxpain__top">
        <div>
          <div className="stat-label">Max pain strike</div>
          <div className="stat-value stat-value--accent">{formatINR(maxPainStrike)}</div>
        </div>
        <div>
          <div className="stat-label">Spot</div>
          <div className="stat-value">{formatINR(spot)}</div>
        </div>
        <div>
          <div className="stat-label">Spot vs max pain</div>
          <div className={`stat-value ${above ? "text-up" : "text-down"}`}>{formatSignedPct(gapPct)}</div>
        </div>
        <div>
          <div className="stat-label">PCR (OI)</div>
          <div className="stat-value">{pcrValue.toFixed(2)}</div>
          <div className="stat-hint">{pcrLabel(pcrValue)}</div>
        </div>
      </div>

      <div className="gauge" aria-label={`Spot is ${Math.abs(gapPct).toFixed(2)} percent ${above ? "above" : "below"} max pain`}>
        <div className="gauge__track">
          <span className="gauge__edge gauge__edge--left">-2%</span>
          <span className="gauge__center" />
          <span className="gauge__edge gauge__edge--right">+2%</span>
          <span className="gauge__marker" style={{ left: `${markerPct}%` }}>
            <span className="gauge__marker-label">Spot</span>
          </span>
        </div>
        <div className="gauge__labels">
          <span>Below max pain</span>
          <span>Max pain {formatINR(maxPainStrike)}</span>
          <span>Above max pain</span>
        </div>
      </div>

      <div className="maxpain__foot">
        <span className="pill pill--neutral">
          {above ? "Expiry gravity bias: downward" : "Expiry gravity bias: upward"}
        </span>
        <span className="stat-hint">
          Total OI {formatCompact(totalCallOI + totalPutOI)} · ATM pain {formatCompact(painAtAtm)} vs max-pain{" "}
          {formatCompact(painAtMax)} ({painReduction.toFixed(1)}% lower)
        </span>
      </div>
    </section>
  );
}
