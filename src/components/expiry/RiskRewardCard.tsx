import { useEffect, useState } from "react";
import { formatINR } from "../../lib/format";
import { riskReward } from "../../lib/optionsMath";

interface RiskRewardCardProps {
  spot: number;
}

type RiskField = "entry" | "stopLoss" | "target";

function parsePositive(value: string): number | null {
  const parsed = Number(value.replace(/,/g, ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function sanitizeNumericText(value: string): string | null {
  const cleaned = value.replace(/,/g, "").trim();
  if (cleaned === "") return "";
  return /^\d*\.?\d*$/.test(cleaned) ? cleaned : null;
}

function displayNumeric(raw: string): string {
  const cleaned = raw.trim();
  if (cleaned === "") return "";
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? formatINR(parsed) : raw;
}

function commitNumeric(raw: string): string {
  const parsed = parsePositive(raw);
  return parsed === null ? raw.trim() : parsed.toFixed(2);
}

export function RiskRewardCard({ spot }: RiskRewardCardProps) {
  const [entry, setEntry] = useState(() => spot.toFixed(2));
  const [stopLoss, setStopLoss] = useState(() => (spot * 0.995).toFixed(2));
  const [target, setTarget] = useState(() => (spot * 1.01).toFixed(2));
  const [activeField, setActiveField] = useState<RiskField | null>(null);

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

  const fields: Array<{ key: RiskField; label: string; value: string; setValue: (value: string) => void }> = [
    { key: "entry", label: "Entry", value: entry, setValue: setEntry },
    { key: "stopLoss", label: "Stop loss", value: stopLoss, setValue: setStopLoss },
    { key: "target", label: "Target", value: target, setValue: setTarget },
  ];

  return (
    <section className="card card--risk">
      <div className="card__header">
        <div>
          <h2>Risk : Reward</h2>
        </div>
      </div>

      <div className="rr-inputs">
        {fields.map((field) => (
          <label className="field" key={field.key}>
            <span>{field.label}</span>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={activeField === field.key ? field.value : displayNumeric(field.value)}
              onFocus={() => setActiveField(field.key)}
              onBlur={() => {
                field.setValue(commitNumeric(field.value));
                setActiveField(null);
              }}
              onChange={(event) => {
                const next = sanitizeNumericText(event.target.value);
                if (next !== null) field.setValue(next);
              }}
            />
          </label>
        ))}
      </div>

      {result ? (
        <>
          <div className="rr-stats risk-stats">
            <div>
              <div className="stat-label">Risk</div>
              <div className="stat-value stat-value--sm text-down">{formatINR(result.risk)}</div>
            </div>
            <div>
              <div className="stat-label">Reward</div>
              <div className="stat-value stat-value--sm text-up">{formatINR(result.reward)}</div>
            </div>
            <div>
              <div className="stat-label">Risk : Reward</div>
              <div className="stat-value stat-value--sm">1 : {result.rr.toFixed(2)}</div>
            </div>
            <div>
              <div className="stat-label">Win rate</div>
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
