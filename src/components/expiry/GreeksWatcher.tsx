import { formatINR } from "../../lib/format";
import { blackScholes, type Greeks } from "../../lib/optionsMath";
import type { OptionChain, OptionChainRow } from "../../types/options";
import { DataTable, type DataColumn } from "../system/DataTable";
import { ExpandableCard } from "../system/ExpandableCard";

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
      <ExpandableCard title="Greeks Watcher" cardId="greeks-watcher" className="card--greeks" jumpToAtm>
        <div className="empty-state">No strikes available to compute Greeks.</div>
      </ExpandableCard>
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

  const callMoneyness = (row: GreeksRow) =>
    row.strike < spot ? "cell-itm" : row.strike > spot ? "cell-otm" : "";
  const putMoneyness = (row: GreeksRow) =>
    row.strike > spot ? "cell-itm" : row.strike < spot ? "cell-otm" : "";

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
    { key: "ce-delta", label: "CE Δ", render: (row) => row.call.delta.toFixed(2), cellClassName: callMoneyness },
    { key: "ce-gamma", label: "CE Γ", render: (row) => row.call.gamma.toFixed(4), cellClassName: callMoneyness },
    {
      key: "ce-theta",
      label: "CE Θ/day",
      render: (row) => <span className="text-down">{row.call.theta.toFixed(2)}</span>,
      cellClassName: callMoneyness,
    },
    { key: "ce-vega", label: "CE Vega", render: (row) => row.call.vega.toFixed(2), cellClassName: callMoneyness },
    {
      key: "ce-status",
      label: "CE premium",
      cellClassName: callMoneyness,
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
    { key: "pe-delta", label: "PE Δ", render: (row) => row.put.delta.toFixed(2), cellClassName: putMoneyness },
    { key: "pe-gamma", label: "PE Γ", render: (row) => row.put.gamma.toFixed(4), cellClassName: putMoneyness },
    {
      key: "pe-theta",
      label: "PE Θ/day",
      render: (row) => <span className="text-down">{row.put.theta.toFixed(2)}</span>,
      cellClassName: putMoneyness,
    },
    { key: "pe-vega", label: "PE Vega", render: (row) => row.put.vega.toFixed(2), cellClassName: putMoneyness },
    {
      key: "pe-status",
      label: "PE premium",
      cellClassName: putMoneyness,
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
    <ExpandableCard title="Greeks Watcher" cardId="greeks-watcher" className="card--greeks" jumpToAtm>
      <div className="rr-stats greeks-stats">
        <div>
          <div className="stat-label" title="ATM straddle delta (CE Δ + PE Δ)">
            Δ
          </div>
          <div className="stat-value stat-value--sm">{atmStraddleDelta.toFixed(2)}</div>
          <div className="stat-hint">CE Δ + PE Δ</div>
        </div>
        <div>
          <div className="stat-label" title="ATM straddle gamma">
            Γ
          </div>
          <div className="stat-value stat-value--sm">{atmStraddleGamma.toFixed(4)}</div>
          <div className="stat-hint">Acceleration per ₹1</div>
        </div>
        <div>
          <div className="stat-label" title="ATM straddle theta per day">
            Θ / day
          </div>
          <div className="stat-value stat-value--sm text-down">{atmStraddleTheta.toFixed(2)}</div>
          <div className="stat-hint">Option buyer decay</div>
        </div>
        <div>
          <div className="stat-label" title="ATM straddle vega">
            Vega
          </div>
          <div className="stat-value stat-value--sm">{atmStraddleVega.toFixed(2)}</div>
          <div className="stat-hint">Per 1% IV move</div>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.strike}
        rowClassName={(row) => (row.isAtm ? "row-atm" : "")}
        minWidth={820}
        ariaLabel="Greeks watcher"
      />
    </ExpandableCard>
  );
}
