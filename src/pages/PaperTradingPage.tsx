import { useMemo, useState } from "react";
import { DataBadge } from "../components/system/DataBadge";
import { DataTable, type DataColumn } from "../components/system/DataTable";
import { FormulaNote } from "../components/system/FormulaNote";
import { Tabs } from "../components/system/Tabs";
import { formatINR } from "../lib/format";
import { riskReward } from "../lib/optionsMath";
import { useTradingStore } from "../store/useTradingStore";
import type { TradeLog, TradeSide, TradeSource } from "../types/trade";

type LogFilter = "all" | "open" | "closed";

const DATE_FORMAT = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function formatTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : DATE_FORMAT.format(date);
}

export function PaperTradingPage() {
  const trades = useTradingStore((state) => state.trades);
  const addTrade = useTradingStore((state) => state.addTrade);
  const closeTrade = useTradingStore((state) => state.closeTrade);
  const deleteTrade = useTradingStore((state) => state.deleteTrade);
  const killSwitch = useTradingStore((state) => state.killSwitch);

  const [filter, setFilter] = useState<LogFilter>("all");
  const [closingId, setClosingId] = useState<string | null>(null);
  const [exitPrice, setExitPrice] = useState("");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Order pad state
  const [source, setSource] = useState<TradeSource>("Manual");
  const [symbol, setSymbol] = useState("NIFTY");
  const [timeframe, setTimeframe] = useState("15m");
  const [side, setSide] = useState<TradeSide>("Buy");
  const [qty, setQty] = useState("75");
  const [entry, setEntry] = useState("182.40");
  const [stopLoss, setStopLoss] = useState("142");
  const [target, setTarget] = useState("242");
  const [maxRiskPct, setMaxRiskPct] = useState("5");
  const [setup, setSetup] = useState("Max Pain Bounce");
  const [setupView, setSetupView] = useState("Bullish");
  const [logic, setLogic] = useState("Spot below max pain, put OI wall support; long ATM CE on retest.");
  const [note, setNote] = useState("Simulated paper trade");
  const [formError, setFormError] = useState<string | null>(null);

  const parsed = useMemo(() => {
    const qtyNum = Number(qty);
    const entryNum = Number(entry);
    const slNum = Number(stopLoss);
    const targetNum = Number(target);
    const maxRiskNum = Number(maxRiskPct);
    return { qtyNum, entryNum, slNum, targetNum, maxRiskNum };
  }, [qty, entry, stopLoss, target, maxRiskPct]);

  const preview = useMemo(() => {
    const { qtyNum, entryNum, slNum, targetNum } = parsed;
    if (!(qtyNum > 0) || !(entryNum > 0) || !(slNum > 0) || !(targetNum > 0)) return null;
    const rr = riskReward(entryNum, slNum, targetNum);
    const riskPct = (Math.abs(entryNum - slNum) / entryNum) * 100;
    const rewardPct = (Math.abs(targetNum - entryNum) / entryNum) * 100;
    return {
      ...rr,
      riskAmount: Math.abs(entryNum - slNum) * qtyNum,
      rewardAmount: Math.abs(targetNum - entryNum) * qtyNum,
      riskPct,
      rewardPct,
    };
  }, [parsed]);

  const validate = (): string | null => {
    const { qtyNum, entryNum, slNum, targetNum, maxRiskNum } = parsed;
    if (!symbol.trim()) return "Symbol is required.";
    if (!(qtyNum > 0)) return "Quantity must be greater than 0.";
    if (!(entryNum > 0)) return "Entry price must be greater than 0.";
    if (!(slNum > 0)) return "Stop loss must be greater than 0.";
    if (!(targetNum > 0)) return "Target must be greater than 0.";
    if (slNum === entryNum) return "Stop loss cannot equal entry price.";
    if (targetNum === entryNum) return "Target cannot equal entry price.";
    if (side === "Buy") {
      if (slNum >= entryNum) return "Buy trade: stop loss must be BELOW entry.";
      if (targetNum <= entryNum) return "Buy trade: target must be ABOVE entry.";
    } else {
      if (slNum <= entryNum) return "Sell trade: stop loss must be ABOVE entry.";
      if (targetNum >= entryNum) return "Sell trade: target must be BELOW entry.";
    }
    const riskPct = (Math.abs(entryNum - slNum) / entryNum) * 100;
    if (!(maxRiskNum > 0)) return "Max risk % must be greater than 0.";
    if (riskPct > maxRiskNum) {
      return `Risk ${riskPct.toFixed(2)}% exceeds the ${maxRiskNum.toFixed(2)}% limit. Tighten the stop loss or raise the limit.`;
    }
    return null;
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (killSwitch) {
      setFormError("Kill switch is active. Release it in the top bar before adding paper trades.");
      return;
    }
    const error = validate();
    if (error) {
      setFormError(error);
      setSuccessMessage(null);
      return;
    }
    const { qtyNum, entryNum, slNum, targetNum } = parsed;
    const trade = addTrade({
      source,
      symbol: symbol.trim().toUpperCase(),
      timeframe,
      side,
      qty: qtyNum,
      entry: entryNum,
      stopLoss: slNum,
      target: targetNum,
      setup: setup.trim(),
      setupView,
      logic: logic.trim(),
      note: note.trim(),
    });
    setFormError(null);
    setSuccessMessage(`Paper trade ${trade.id} opened: ${trade.side} ${trade.symbol} × ${trade.qty} @ ${formatINR(trade.entry)}.`);
  };

  const confirmClose = (trade: TradeLog) => {
    const price = Number(exitPrice);
    if (!(price > 0)) return;
    closeTrade(trade.id, price);
    setClosingId(null);
    setExitPrice("");
  };

  const handleDelete = (trade: TradeLog) => {
    if (window.confirm(`Delete paper trade ${trade.side} ${trade.symbol} qty ${trade.qty}? This cannot be undone.`)) {
      deleteTrade(trade.id);
    }
  };

  const stats = useMemo(() => {
    const open = trades.filter((trade) => trade.status === "open");
    const closed = trades.filter((trade) => trade.status === "closed");
    const realised = closed.reduce((sum, trade) => sum + (trade.pnl ?? 0), 0);
    const wins = closed.filter((trade) => (trade.pnl ?? 0) > 0).length;
    const winRate = closed.length ? (wins / closed.length) * 100 : 0;
    return { open: open.length, closed: closed.length, realised, winRate };
  }, [trades]);

  const visibleTrades = useMemo(
    () => trades.filter((trade) => (filter === "all" ? true : trade.status === filter)),
    [trades, filter],
  );

  const columns: Array<DataColumn<TradeLog>> = [
    {
      key: "created",
      label: "Opened",
      align: "left",
      render: (row) => (
        <span className="fno-symbol">
          <strong>{formatTime(row.createdAt)}</strong>
          <span>{row.source} · {row.timeframe}</span>
        </span>
      ),
    },
    {
      key: "symbol",
      label: "Symbol",
      align: "left",
      render: (row) => (
        <span className="fno-symbol">
          <strong>{row.symbol}</strong>
          <span>{row.setup || "No setup"} · {row.setupView}</span>
        </span>
      ),
    },
    {
      key: "side",
      label: "Side",
      render: (row) => <span className={`pill ${row.side === "Buy" ? "pill--up" : "pill--down"}`}>{row.side}</span>,
    },
    { key: "qty", label: "Qty", render: (row) => row.qty },
    { key: "entry", label: "Entry", render: (row) => formatINR(row.entry) },
    { key: "sl", label: "Stop loss", render: (row) => formatINR(row.stopLoss) },
    { key: "target", label: "Target", render: (row) => formatINR(row.target) },
    {
      key: "status",
      label: "Status",
      render: (row) => (
        <span className={`pill ${row.status === "open" ? "pill--warn" : "pill--neutral"}`}>
          {row.status === "open" ? "Open" : `Closed @ ${formatINR(row.exit ?? 0)}`}
        </span>
      ),
    },
    {
      key: "pnl",
      label: "P&L",
      render: (row) =>
        row.status === "closed" ? (
          <span className={(row.pnl ?? 0) >= 0 ? "text-up" : "text-down"}>
            {(row.pnl ?? 0) >= 0 ? "+" : "−"}₹{Math.abs(row.pnl ?? 0).toFixed(2)}
          </span>
        ) : (
          <span className="stat-hint">Unrealised</span>
        ),
    },
    {
      key: "actions",
      label: "Actions",
      align: "right",
      render: (row) => (
        <span className="row-actions">
          {row.status === "open" ? (
            closingId === row.id ? (
              <>
                <input
                  type="number"
                  step="0.05"
                  min="0.05"
                  className="inline-input"
                  placeholder="Exit"
                  aria-label={`Exit price for ${row.symbol}`}
                  value={exitPrice}
                  onChange={(event) => setExitPrice(event.target.value)}
                />
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  disabled={!(Number(exitPrice) > 0)}
                  onClick={() => confirmClose(row)}
                >
                  Save
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setClosingId(null);
                    setExitPrice("");
                  }}
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => {
                  setClosingId(row.id);
                  setExitPrice("");
                }}
              >
                Close trade
              </button>
            )
          ) : null}
          <button type="button" className="btn-danger btn-sm" onClick={() => handleDelete(row)}>
            Delete
          </button>
        </span>
      ),
    },
  ];

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="eyebrow">Paper Trading · Issues #2 / #8</div>
          <h1>Paper Trading &amp; Trade Logs</h1>
          <p className="page-subtitle">
            Simulated order pad with strict stop-loss side validation, risk-% limits and a persistent local trade log.
            No real orders can be placed.
          </p>
        </div>
        <div className="page-header__right">
          <DataBadge />
        </div>
      </header>

      <div className="stat-grid stat-grid--four">
        <div className="card stat-card">
          <div className="stat-label">Open trades</div>
          <div className="stat-value">{stats.open}</div>
          <div className="stat-hint">Paper only</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Closed trades</div>
          <div className="stat-value">{stats.closed}</div>
          <div className="stat-hint">Realised P&amp;L tracked</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Realised P&amp;L</div>
          <div className={`stat-value ${stats.realised >= 0 ? "text-up" : "text-down"}`}>
            {stats.realised >= 0 ? "+" : "−"}₹{Math.abs(stats.realised).toFixed(2)}
          </div>
          <div className="stat-hint">Simulated paper results</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Win rate (closed)</div>
          <div className="stat-value">{stats.winRate.toFixed(1)}%</div>
          <div className="stat-hint">Wins ÷ closed trades</div>
        </div>
      </div>

      {killSwitch ? (
        <section className="card security-banner">
          <h2>Kill switch active</h2>
          <p className="stat-hint">
            The AI agent and paper auto-trading are stopped. New paper trades are blocked until the kill switch is
            released in the top bar.
          </p>
        </section>
      ) : null}

      <div className="grid-2">
        <section className="card">
          <div className="card__header">
            <div>
              <h2>Paper Order Pad</h2>
              <p className="card__subtitle">All fields validated before the trade is written to the log.</p>
            </div>
            <DataBadge />
          </div>
          <form className="provider-form" onSubmit={handleSubmit} noValidate>
            <label className="field">
              <span>Symbol</span>
              <input type="text" value={symbol} onChange={(event) => setSymbol(event.target.value)} />
            </label>
            <label className="field">
              <span>Timeframe</span>
              <select value={timeframe} onChange={(event) => setTimeframe(event.target.value)}>
                {["1m", "5m", "15m", "30m", "1h", "1d"].map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Side</span>
              <select
                value={side}
                onChange={(event) => {
                  const nextSide = event.target.value as TradeSide;
                  setSide(nextSide);
                  // Keep SL/target on the correct side of entry when flipping direction.
                  const entryNum = Number(entry) || 0;
                  if (entryNum > 0) {
                    const risk = Math.abs(entryNum - (Number(stopLoss) || entryNum * 0.95)) || entryNum * 0.05;
                    const reward = Math.abs((Number(target) || entryNum * 1.1) - entryNum) || entryNum * 0.1;
                    setStopLoss((nextSide === "Buy" ? entryNum - risk : entryNum + risk).toFixed(2));
                    setTarget((nextSide === "Buy" ? entryNum + reward : entryNum - reward).toFixed(2));
                  }
                }}
              >
                <option value="Buy">Buy</option>
                <option value="Sell">Sell</option>
              </select>
            </label>
            <label className="field">
              <span>Source</span>
              <select value={source} onChange={(event) => setSource(event.target.value as TradeSource)}>
                <option value="Manual">Manual</option>
                <option value="AI">AI</option>
              </select>
            </label>
            <label className="field">
              <span>Quantity</span>
              <input type="number" min={1} step={1} value={qty} onChange={(event) => setQty(event.target.value)} />
            </label>
            <label className="field">
              <span>Entry price</span>
              <input type="number" min={0.05} step="0.05" value={entry} onChange={(event) => setEntry(event.target.value)} />
            </label>
            <label className="field">
              <span>Stop loss</span>
              <input type="number" min={0.05} step="0.05" value={stopLoss} onChange={(event) => setStopLoss(event.target.value)} />
            </label>
            <label className="field">
              <span>Target</span>
              <input type="number" min={0.05} step="0.05" value={target} onChange={(event) => setTarget(event.target.value)} />
            </label>
            <label className="field">
              <span>Max risk % per trade</span>
              <input
                type="number"
                min={0.1}
                step="0.1"
                value={maxRiskPct}
                onChange={(event) => setMaxRiskPct(event.target.value)}
              />
            </label>
            <label className="field">
              <span>Setup</span>
              <input type="text" value={setup} onChange={(event) => setSetup(event.target.value)} />
            </label>
            <label className="field">
              <span>Setup view</span>
              <select value={setupView} onChange={(event) => setSetupView(event.target.value)}>
                {["Bullish", "Bearish", "Sideways", "Volatility"].map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <label className="field provider-form__wide">
              <span>Logic</span>
              <input type="text" value={logic} onChange={(event) => setLogic(event.target.value)} />
            </label>
            <label className="field provider-form__wide">
              <span>Note</span>
              <input type="text" value={note} onChange={(event) => setNote(event.target.value)} />
            </label>
            {formError ? <p className="form-error provider-form__wide">{formError}</p> : null}
            {successMessage ? <p className="form-success provider-form__wide">{successMessage}</p> : null}
            <div className="provider-form__wide">
              <button type="submit" className="btn-primary" disabled={killSwitch}>
                Open paper trade
              </button>
            </div>
          </form>
        </section>

        <section className="card">
          <div className="card__header">
            <div>
              <h2>Risk Preview &amp; Validation</h2>
              <p className="card__subtitle">Live calculation before the order is accepted.</p>
            </div>
            <DataBadge />
          </div>
          {preview ? (
            <>
              <div className="rr-stats">
                <div>
                  <div className="stat-label">Risk / unit</div>
                  <div className="stat-value stat-value--sm text-down">{formatINR(preview.risk)}</div>
                </div>
                <div>
                  <div className="stat-label">Reward / unit</div>
                  <div className="stat-value stat-value--sm text-up">{formatINR(preview.reward)}</div>
                </div>
                <div>
                  <div className="stat-label">R : R</div>
                  <div className="stat-value stat-value--sm">{preview.rr.toFixed(2)}</div>
                </div>
                <div>
                  <div className="stat-label">Win rate needed</div>
                  <div className="stat-value stat-value--sm">{preview.winRateNeeded.toFixed(1)}%</div>
                </div>
              </div>
              <div className="rr-bar" aria-hidden="true">
                <div
                  className="rr-bar__risk"
                  style={{ width: `${(preview.risk / (preview.risk + preview.reward || 1)) * 100}%` }}
                />
                <div
                  className="rr-bar__reward"
                  style={{ width: `${(preview.reward / (preview.risk + preview.reward || 1)) * 100}%` }}
                />
              </div>
              <p className="stat-hint">
                Risk ₹{preview.riskAmount.toFixed(2)} ({preview.riskPct.toFixed(2)}% of entry) · Reward ₹
                {preview.rewardAmount.toFixed(2)} ({preview.rewardPct.toFixed(2)}% of entry) · Limit{" "}
                {parsed.maxRiskNum > 0 ? parsed.maxRiskNum.toFixed(2) : "—"}%
              </p>
              <ul className="check-list validation-list">
                <li className={side === "Buy" ? (parsed.slNum < parsed.entryNum ? "ok" : "bad") : parsed.slNum > parsed.entryNum ? "ok" : "bad"}>
                  {side === "Buy" ? "Stop loss below entry" : "Stop loss above entry"}:{" "}
                  {parsed.slNum < parsed.entryNum ? "SL below" : parsed.slNum > parsed.entryNum ? "SL above" : "SL equals entry"}
                </li>
                <li className={side === "Buy" ? (parsed.targetNum > parsed.entryNum ? "ok" : "bad") : parsed.targetNum < parsed.entryNum ? "ok" : "bad"}>
                  {side === "Buy" ? "Target above entry" : "Target below entry"}:{" "}
                  {parsed.targetNum > parsed.entryNum ? "target above" : parsed.targetNum < parsed.entryNum ? "target below" : "target equals entry"}
                </li>
                <li className={parsed.qtyNum > 0 ? "ok" : "bad"}>Quantity greater than zero</li>
                <li className={preview.riskPct <= parsed.maxRiskNum ? "ok" : "bad"}>
                  Risk {preview.riskPct.toFixed(2)}% ≤ max {parsed.maxRiskNum > 0 ? parsed.maxRiskNum.toFixed(2) : "—"}%
                </li>
              </ul>
            </>
          ) : (
            <div className="empty-state">Enter valid positive numbers for qty, entry, stop loss and target to see the risk preview.</div>
          )}
          <FormulaNote
            label="Formulas"
            formula="Risk = |entry − SL| · Reward = |target − entry| · R:R = Reward ÷ Risk · Win rate needed = Risk ÷ (Risk + Reward) × 100"
            inputs={`Side ${side} · qty ${qty || "—"} · entry ${entry || "—"} · SL ${stopLoss || "—"} · target ${target || "—"}`}
          />
        </section>
      </div>

      <section className="card">
        <div className="card__header">
          <div>
            <h2>Trade Logs</h2>
            <p className="card__subtitle">
              Persisted in this browser&apos;s local storage. {trades.length} total paper trades · simulated only.
            </p>
          </div>
          <DataBadge />
        </div>
        <div className="radar-controls">
          <Tabs
            ariaLabel="Trade log filter"
            active={filter}
            onChange={setFilter}
            tabs={[
              { id: "all", label: "All", count: trades.length },
              { id: "open", label: "Open", count: trades.filter((trade) => trade.status === "open").length },
              { id: "closed", label: "Closed", count: trades.filter((trade) => trade.status === "closed").length },
            ]}
          />
        </div>
        <DataTable
          columns={columns}
          rows={visibleTrades}
          rowKey={(row) => row.id}
          minWidth={1040}
          ariaLabel="Paper trade logs"
          emptyMessage="No paper trades in this view. Open one from the order pad above."
        />
        <p className="card__footnote">
          Closing a trade stores the exit price and computes P&amp;L = (exit − entry) × qty for buys, (entry − exit) × qty
          for sells. Deleting asks for confirmation first.
        </p>
      </section>
    </div>
  );
}
