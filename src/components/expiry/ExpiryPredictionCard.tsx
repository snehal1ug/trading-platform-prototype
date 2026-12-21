import { formatINR } from "../../lib/format";
import { predictExpiryBias } from "../../lib/optionsMath";
import { DataBadge } from "../system/DataBadge";
import { FormulaNote } from "../system/FormulaNote";

interface ExpiryPredictionCardProps {
  spot: number;
  maxPainStrike: number;
  pcrValue: number;
  straddlePremium: number;
  support: number;
  resistance: number;
  momentumPct: number;
}

const BIAS_CLASS: Record<string, string> = {
  Bullish: "pill--up",
  Bearish: "pill--down",
  Sideways: "pill--warn",
};

export function ExpiryPredictionCard({
  spot,
  maxPainStrike,
  pcrValue,
  straddlePremium,
  support,
  resistance,
  momentumPct,
}: ExpiryPredictionCardProps) {
  const prediction = predictExpiryBias({
    spot,
    maxPainStrike,
    pcrValue,
    straddlePremium,
    support,
    resistance,
    momentumPct,
  });

  const momentumLabel =
    Math.abs(momentumPct) > 0.25 ? (momentumPct > 0 ? "Momentum" : "Momentum down") : "Sideways / range-bound";

  return (
    <section className="card">
      <div className="card__header">
        <div>
          <h2>Momentum vs Sideways Prediction</h2>
          <p className="card__subtitle">Bias score from max-pain gap, PCR regime, intraday momentum and range width.</p>
        </div>
        <DataBadge />
      </div>

      <div className="prediction-head">
        <span className={`pill ${BIAS_CLASS[prediction.bias] ?? "pill--neutral"}`}>{prediction.bias}</span>
        <span className="stat-hint">
          Confidence {prediction.confidence}% · {momentumLabel} ({momentumPct >= 0 ? "+" : ""}
          {momentumPct.toFixed(2)}%)
        </span>
      </div>

      <div className="rr-stats prediction-stats">
        <div>
          <div className="stat-label">Expected move low</div>
          <div className="stat-value stat-value--sm text-down">{formatINR(prediction.expectedMoveLow)}</div>
        </div>
        <div>
          <div className="stat-label">Expected move high</div>
          <div className="stat-value stat-value--sm text-up">{formatINR(prediction.expectedMoveHigh)}</div>
        </div>
        <div>
          <div className="stat-label">Expected move</div>
          <div className="stat-value stat-value--sm">±{prediction.expectedMovePct.toFixed(2)}%</div>
        </div>
      </div>

      <ul className="reason-list">
        {prediction.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>

      <FormulaNote
        label="Formula"
        formula="Bias score = sign(spot − max pain) + PCR regime (±0.5) + momentum (±1); expected band = spot ± ATM straddle"
        inputs={`Spot ${formatINR(spot)} · Max pain ${formatINR(maxPainStrike)} · PCR ${pcrValue.toFixed(2)} · Straddle ${formatINR(
          straddlePremium,
        )} · S1 ${formatINR(support)} / R1 ${formatINR(resistance)} · Momentum ${momentumPct.toFixed(2)}%`}
      />
    </section>
  );
}
