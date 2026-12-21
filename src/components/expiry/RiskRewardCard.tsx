import { useEffect, useState } from "react";
import { formatINR } from "../../lib/format";
import { riskReward } from "../../lib/optionsMath";
import { DataBadge } from "../system/DataBadge";

interface RiskRewardCardProps {
  spot: number;
}

function parsePositive(value: string): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function RiskRewardCard({ spot }: RiskRewardCardProps) {
  const [entry, setEntry] = useState(() => spot.toFixed(2));
  const [stopLoss, setStopLoss] = useState(() => (spot * 0.995).toFixed(2));
  const [target, setTarget] = useState(() => (spot * 1.01).toFixed(2));

  useEffect(() => {
    setEntry(spot.toFixed(2));
    setStopLoss((spot * 0.995).toFixed(2));
    setTarget((spot * 1.01).toFixed(2));
  }, [spot]);

  const entryNum = parsePositive(entry);
  const slNum = parsePositive(stopLoss);
  const targetNum = parsePositive(target);
  const valid = entryNum !== null && slNum !== null && targetNum !== null && entryNum !== slNum && entryNum !== targetNum;

  const result = valid ? riskReward(entryNum, slNum, targetNum) : null;
  const riskShare = result && result.risk + result.reward > 0 ? (result.risk / (result.risk + result.reward)) * 100 : 50;

  return (
    <section className="card">
      <div className="card__header">
        <div>
          <h2>Risk : Reward</h2>
          <p className="card__subtitle">Buyer/seller planner for a single simulated strike setup.</p>
        </div>
        <DataBadge />
      </div>

      <div className="rr-inputs">
        <label className="field">
          <span>Entry</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.05"
            value={entry}
            onChange={(event) => setEntry(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Stop loss</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.05"
            value={stopLoss}
            onChange={(event) => setStopLoss(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Target</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.05"
            value={target}
            onChange={(event) => setTarget(event.target.value)}
          />
        </label>
      </div>

      {result ? (
        <>
          <div className="rr-stats">
            <div>
              <div className="stat-label">Risk</div>
              <div className="stat-value stat-value--sm text-down">{formatINR(result.risk)}</div>
            </div>
            <div>
              <div className="stat-label">Reward</div>
              <div className="stat-value stat-value--sm text-up">{formatINR(result.reward)}</div>
            </div>
            <div>
              <div className="stat-label">R : R</div>
              <div className="stat-value stat-value--sm">{result.rr.toFixed(2)} : 1</div>
            </div>
            <div>
              <div className="stat-label">Win rate needed</div>
              <div className="stat-value stat-value--sm">{result.winRateNeeded.toFixed(1)}%</div>
            </div>
          </div>

          <div className="rr-bar" aria-hidden="true">
            <div className="rr-bar__risk" style={{ width: `${riskShare}%` }} />
            <div className="rr-bar__reward" style={{ width: `${100 - riskShare}%` }} />
          </div>
          <div className="rr-bar__labels">
            <span>Risk</span>
            <span>Reward</span>
          </div>
        </>
      ) : (
        <div className="empty-state">Enter positive entry, stop-loss and target values (entry must differ from both).</div>
      )}
    </section>
  );
}
