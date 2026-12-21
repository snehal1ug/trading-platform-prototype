import { formatINR } from "../../lib/format";
import { blackScholes, type Greeks } from "../../lib/optionsMath";
import type { OptionChain, OptionChainRow } from "../../types/options";
import { DataBadge } from "../system/DataBadge";
import { DataTable, type DataColumn } from "../system/DataTable";
import { FormulaNote } from "../system/FormulaNote";

interface GreeksWatcherProps {
  chain: OptionChain;
  spot: number;
  daysToExpiry: number;
}

interface GreeksRow {
  strike: number;
  call: Greeks;
  put: Greeks;
  callChangePct: number;
  putChangePct: number;
  isAtm: boolean;
}

function decayStatus(changePct: number): { label: string; className: string } {
  if (changePct >= 0.5) return { label: "Increasing", className: "text-up" };
  if (changePct <= -0.5) return { label: "Decaying", className: "text-down" };
  return { label: "Flat", className: "stat-hint" };
}

export function GreeksWatcher({ chain, spot, daysToExpiry }: GreeksWatcherProps) {
  if (!chain.length) {
    return (
      <section className="card">
        <div className="card__header">
          <h2>Greeks Watcher</h2>
          <DataBadge />
        </div>
        <div className="empty-state">No strikes available to compute Greeks.</div>
      </section>
    );
  }

  const atmStrike = chain.reduce((best, row) => (Math.abs(row.strike - spot) < Math.abs(best.strike - spot) ? row : best))
    .strike;
  // Minimum 0.25 day keeps expiry-day theta/gamma readable; Black-Scholes clamps at 1 minute internally.
  const dte = Math.max(daysToExpiry, 0.25);
  const atmIdx = chain.findIndex((row) => row.strike === atmStrike);
  const visible = chain.slice(Math.max(0, atmIdx - 2), Math.min(chain.length, atmIdx + 3));

  const rows: GreeksRow[] = visible.map((row: OptionChainRow) => ({
    strike: row.strike,
    call: blackScholes({ spot, strike: row.strike, daysToExpiry: dte, iv: row.callIV, type: "CE" }),
    put: blackScholes({ spot, strike: row.strike, daysToExpiry: dte, iv: row.putIV, type: "PE" }),
    callChangePct: row.callChangePct,
    putChangePct: row.putChangePct,
    isAtm: row.strike === atmStrike,
  }));

  const atmRow = rows.find((row) => row.isAtm) ?? rows[0];
  const atmStraddleTheta = atmRow.call.theta + atmRow.put.theta;
  const atmStraddleGamma = atmRow.call.gamma + atmRow.put.gamma;
  const atmStraddleVega = atmRow.call.vega + atmRow.put.vega;
  const atmStraddleDelta = atmRow.call.delta + atmRow.put.delta;

  const columns: Array<DataColumn<GreeksRow>> = [
    {
      key: "strike",
      label: "Strike",
      align: "left",
      render: (row) => (
        <span className="fno-symbol">
          <strong>{formatINR(row.strike)}</strong>
          {row.isAtm ? <span>ATM</span> : null}
        </span>
      ),
    },
    { key: "ce-delta", label: "CE Δ", render: (row) => row.call.delta.toFixed(2) },
    { key: "ce-gamma", label: "CE Γ", render: (row) => row.call.gamma.toFixed(4) },
    { key: "ce-theta", label: "CE Θ/day", render: (row) => <span className="text-down">{row.call.theta.toFixed(2)}</span> },
    { key: "ce-vega", label: "CE Vega", render: (row) => row.call.vega.toFixed(2) },
    {
      key: "ce-status",
      label: "CE premium",
      render: (row) => {
        const status = decayStatus(row.callChangePct);
        return (
          <span className={status.className}>
            {status.label} {row.callChangePct >= 0 ? "+" : ""}
            {row.callChangePct.toFixed(1)}%
          </span>
        );
      },
    },
    { key: "pe-delta", label: "PE Δ", render: (row) => row.put.delta.toFixed(2) },
    { key: "pe-gamma", label: "PE Γ", render: (row) => row.put.gamma.toFixed(4) },
    { key: "pe-theta", label: "PE Θ/day", render: (row) => <span className="text-down">{row.put.theta.toFixed(2)}</span> },
    { key: "pe-vega", label: "PE Vega", render: (row) => row.put.vega.toFixed(2) },
    {
      key: "pe-status",
      label: "PE premium",
      render: (row) => {
        const status = decayStatus(row.putChangePct);
        return (
          <span className={status.className}>
            {status.label} {row.putChangePct >= 0 ? "+" : ""}
            {row.putChangePct.toFixed(1)}%
          </span>
        );
      },
    },
  ];

  return (
    <section className="card">
      <div className="card__header">
        <div>
          <h2>Greeks Watcher</h2>
          <p className="card__subtitle">
            Black-Scholes Greeks around ATM {formatINR(atmStrike)} · modelled at {dte.toFixed(2)} day
            {dte === 1 ? "" : "s"} to expiry. Decay / increasing is read from each leg&apos;s premium change.
          </p>
        </div>
        <DataBadge />
      </div>

      <div className="rr-stats greeks-stats">
        <div>
          <div className="stat-label">Straddle Δ</div>
          <div className="stat-value stat-value--sm">{atmStraddleDelta.toFixed(2)}</div>
          <div className="stat-hint">CE Δ + PE Δ</div>
        </div>
        <div>
          <div className="stat-label">Straddle Γ</div>
          <div className="stat-value stat-value--sm">{atmStraddleGamma.toFixed(4)}</div>
          <div className="stat-hint">Acceleration per ₹1</div>
        </div>
        <div>
          <div className="stat-label">Straddle Θ / day</div>
          <div className="stat-value stat-value--sm text-down">{atmStraddleTheta.toFixed(2)}</div>
          <div className="stat-hint">Decay collected by sellers</div>
        </div>
        <div>
          <div className="stat-label">Straddle Vega</div>
          <div className="stat-value stat-value--sm">{atmStraddleVega.toFixed(2)}</div>
          <div className="stat-hint">Per 1% IV move</div>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.strike}
        rowClassName={(row) => (row.isAtm ? "row-atm" : "")}
        minWidth={980}
        ariaLabel="Greeks watcher"
      />

      <FormulaNote
        label="Formula"
        formula="Black-Scholes d1 = [ln(S/K) + (r + σ²/2)T] ÷ (σ√T) · Θ = daily time decay (negative for long options) · Γ = N′(d1) ÷ (Sσ√T) · Vega = S·N′(d1)·√T ÷ 100"
        inputs={`S ${formatINR(spot)} · K ATM ${formatINR(atmStrike)} · T ${(dte / 365).toFixed(5)} yr · r 6.5% · IV CE ${atmRow.call.iv.toFixed(
          1,
        )}% / PE ${atmRow.put.iv.toFixed(1)}%`}
      />
    </section>
  );
}
