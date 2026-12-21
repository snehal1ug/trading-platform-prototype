import { formatINR } from "../../lib/format";
import type { OptionChain } from "../../types/options";
import { DataBadge } from "../system/DataBadge";

interface StraddleStrangleCardProps {
  chain: OptionChain;
  spot: number;
}

export function StraddleStrangleCard({ chain, spot }: StraddleStrangleCardProps) {
  if (!chain.length) {
    return (
      <section className="card">
        <div className="card__header">
          <h2>Straddle / Strangle</h2>
          <DataBadge />
        </div>
        <div className="empty-state">No strikes available to price straddle and strangle.</div>
      </section>
    );
  }

  const atmIndex = chain.reduce(
    (bestIdx, row, idx) => (Math.abs(row.strike - spot) < Math.abs(chain[bestIdx].strike - spot) ? idx : bestIdx),
    0,
  );
  const atm = chain[atmIndex];
  const putRow = chain[Math.max(0, atmIndex - 1)];
  const callRow = chain[Math.min(chain.length - 1, atmIndex + 1)];

  const straddlePremium = atm.callLTP + atm.putLTP;
  const straddleLow = atm.strike - straddlePremium;
  const straddleHigh = atm.strike + straddlePremium;

  const stranglePremium = putRow.putLTP + callRow.callLTP;
  const strangleLow = putRow.strike - stranglePremium;
  const strangleHigh = callRow.strike + stranglePremium;

  const straddlePct = spot ? (straddlePremium / spot) * 100 : 0;

  return (
    <section className="card">
      <div className="card__header">
        <div>
          <h2>Straddle / Strangle</h2>
          <p className="card__subtitle">Premium pressure and breakevens for the nearest strikes.</p>
        </div>
        <DataBadge />
      </div>

      <div className="pressure-grid">
        <div className="pressure-panel">
          <div className="pressure-panel__label">
            ATM Straddle <span className="pill pill--neutral">{formatINR(atm.strike)}</span>
          </div>
          <div className="pressure-panel__value">{formatINR(straddlePremium)}</div>
          <div className="stat-hint">{straddlePct.toFixed(2)}% of spot</div>
          <div className="pressure-panel__be">
            <span>Breakeven</span>
            <span>
              {formatINR(straddleLow)} — {formatINR(straddleHigh)}
            </span>
          </div>
        </div>

        <div className="pressure-panel">
          <div className="pressure-panel__label">
            Near Strangle{" "}
            <span className="pill pill--neutral">
              {putRow.strike}P / {callRow.strike}C
            </span>
          </div>
          <div className="pressure-panel__value">{formatINR(stranglePremium)}</div>
          <div className="stat-hint">
            {spot ? ((stranglePremium / spot) * 100).toFixed(2) : "0.00"}% of spot
          </div>
          <div className="pressure-panel__be">
            <span>Breakeven</span>
            <span>
              {formatINR(strangleLow)} — {formatINR(strangleHigh)}
            </span>
          </div>
        </div>
      </div>

      <div className="card__footnote">
        <span className="pill pill--warn">Short-vol bias watch</span>
        <span>
          Premium sellers win if expiry pins near {formatINR(atm.strike)}; buyers need a move beyond the breakeven
          band.
        </span>
      </div>
    </section>
  );
}
