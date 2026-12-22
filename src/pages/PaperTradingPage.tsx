import { useMemo, useState } from "react";
import { DataBadge } from "../components/system/DataBadge";
import { DataTable, type DataColumn } from "../components/system/DataTable";
import { FormulaNote } from "../components/system/FormulaNote";
import { StatusDot } from "../components/system/StatusDot";
import { Tabs } from "../components/system/Tabs";
import { formatINR } from "../lib/format";
import { tradesToCsv } from "../lib/tradeCsv";
import { riskReward } from "../lib/optionsMath";
import { useTradingStore } from "../store/useTradingStore";
import type { TradeLog, TradeSide, TradeSource } from "../types/trade";

export { tradesToCsv } from "../lib/tradeCsv";

type LogFilter = "all" | "open" | "closed" | "AI" | "Manual";

const DATE_FORMAT = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const EXIT_REASONS = ["Target hit", "Stop loss hit", "Trailing SL hit", "Time exit", "Manual exit", "Thesis invalidated"];

function formatTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : DATE_FORMAT.format(date);
}

function optionalNumber(value: string): number | undefined {
  if (value.trim() === "") return undefined;
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : undefined;
}

export function PaperTradingPage() {
  const trades = useTradingStore((state) => state.trades);
  const addTrade = useTradingStore((state) => state.addTrade);
  const findDuplicateTrade = useTradingStore((state) => state.findDuplicateTrade);
  const closeTrade = useTradingStore((state) => state.closeTrade);
  const deleteTrade = useTradingStore((state) => state.deleteTrade);
  const killSwitch = useTradingStore((state) => state.killSwitch);

  const [filter, setFilter] = useState<LogFilter>("all");
  const [closingId, setClosingId] = useState<string | null>(null);
  const [exitPrice, setExitPrice] = useState("");
  const [exitReason, setExitReason] = useState(EXIT_REASONS[0]);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Order pad state — AI + Manual share the exact same format.
  const [source, setSource] = useState<TradeSource>("Manual");
  const [symbol, setSymbol] = useState("NIFTY");
  const [timeframe, setTimeframe] = useState("15m");
  const [side, setSide] = useState<TradeSide>("Buy");
  const [qty, setQty] = useState("75");
  const [entry, setEntry] = useState("182.40");
  const [stopLoss, setStopLoss] = useState("142");
  const [tightSl, setTightSl] = useState("");
  const [trailingSl, setTrailingSl] = useState("");
  const [target, setTarget] = useState("242");
  const [target2, setTarget2] = useState("282");
  const [target3, setTarget3] = useState("322");
  const [maxRiskPct, setMaxRiskPct] = useState("5");
  const [setup, setSetup] = useState("Max Pain Bounce");
  const [setupView, setSetupView] = useState("Bullish");
  const [trigger, setTrigger] = useState("Retest of VWAP with put OI wall holding at 26,400");
  const [warning, setWarning] = useState("Expiry-day theta decay accelerates after 1:30 PM");
  const [planA, setPlanA] = useState("Book 50% at Target 1, trail rest with 15m swing low");
  const [planB, setPlanB] = useState("Exit on 15m close below SL; no averaging down");
  const [ifPlan, setIfPlan] = useState("If spot closes below S1, flip to bearish and re-plan");
  const [takeaway, setTakeaway] = useState("");
  const [logicalEntry, setLogicalEntry] = useState("Above max pain with positive PCR and higher-low structure");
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
    if (!symbol.trim()) return "Instrument is required.";
    if (!(qtyNum > 0)) return "Quantity must be greater than 0.";
    if (!(entryNum > 0)) return "Entry price must be greater than 0.";
    if (!(slNum > 0)) return "Stop loss must be greater than 0.";
    if (!(targetNum > 0)) return "Target 1 must be greater than 0.";
    if (slNum === entryNum) return "Stop loss cannot equal entry price.";
    if (targetNum === entryNum) return "Target 1 cannot equal entry price.";
    if (side === "Buy") {
      if (slNum >= entryNum) return "Buy trade: stop loss must be BELOW entry.";
      if (targetNum <= entryNum) return "Buy trade: target 1 must be ABOVE entry.";
      if (optionalNumber(target2) !== undefined && (optionalNumber(target2) as number) < targetNum) {
        return "Buy trade: Target 2 must be at or above Target 1.";
      }
      if (optionalNumber(target3) !== undefined && (optionalNumber(target3) as number) < (optionalNumber(target2) ?? targetNum)) {
        return "Buy trade: Target 3 must be at or above Target 2.";
      }
    } else {
      if (slNum <= entryNum) return "Sell trade: stop loss must be ABOVE entry.";
      if (targetNum >= entryNum) return "Sell trade: target 1 must be BELOW entry.";
      if (optionalNumber(target2) !== undefined && (optionalNumber(target2) as number) > targetNum) {
        return "Sell trade: Target 2 must be at or below Target 1.";
      }
      if (optionalNumber(target3) !== undefined && (optionalNumber(target3) as number) > (optionalNumber(target2) ?? targetNum)) {
        return "Sell trade: Target 3 must be at or below Target 2.";
      }
    }
    const riskPct = (Math.abs(entryNum - slNum) / entryNum) * 100;
    if (!(maxRiskNum > 0)) return "Max risk % must be greater than 0.";
    if (riskPct > maxRiskNum) {
      return `Risk ${riskPct.toFixed(2)}% exceeds the ${maxRiskNum.toFixed(2)}% limit. Tighten the stop loss or raise the limit.`;
    }
    if (optionalNumber(tightSl) !== undefined) {
      const tight = optionalNumber(tightSl) as number;
      if (side === "Buy" && tight >= entryNum) return "Tight SL must be below entry for a Buy.";
      if (side === "Sell" && tight <= entryNum) return "Tight SL must be above entry for a Sell.";
    }
    return null;
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (killSwitch) {
      setFormError("Kill switch is active. Release it in the left sidebar before adding paper trades.");
      return;
    }
    const error = validate();
    if (error) {
      setFormError(error);
      setSuccessMessage(null);
      return;
    }
    const { qtyNum, entryNum, slNum, targetNum } = parsed;
    const cleanSymbol = symbol.trim().toUpperCase();
    const dedupeKey =
      source === "AI"
        ? `${cleanSymbol}|${timeframe}|${side}|${entryNum}|${setup.trim().toLowerCase()}`
        : undefined;
    if (dedupeKey) {
      const duplicate = findDuplicateTrade(dedupeKey);
      if (duplicate) {
        setFormError(
          `Duplicate AI trade skipped: the same ${side} ${cleanSymbol} ${timeframe} setup at ${formatINR(entryNum)} is already logged as ${duplicate.id}.`,
        );
        setSuccessMessage(null);
        return;
      }
    }
    const trade = addTrade({
      source,
      symbol: cleanSymbol,
      timeframe,
      side,
      qty: qtyNum,
      entry: entryNum,
      stopLoss: slNum,
      target: targetNum,
      target2: optionalNumber(target2),
      target3: optionalNumber(target3),
      tightSl: optionalNumber(tightSl),
      trailingSl: optionalNumber(trailingSl),
      rr: Number(preview?.rr.toFixed(2) ?? 0),
      setup: setup.trim(),
      setupView,
      logic: logic.trim(),
      note: note.trim(),
      trigger: trigger.trim(),
      warning: warning.trim(),
      planA: planA.trim(),
      planB: planB.trim(),
      ifPlan: ifPlan.trim(),
      takeaway: takeaway.trim(),
      logicalEntry: logicalEntry.trim(),
      dedupeKey,
    });
    setFormError(null);
    setSuccessMessage(
      `Paper trade ${trade.id} opened: ${trade.side} ${trade.symbol} × ${trade.qty} @ ${formatINR(trade.entry)}.`,
    );
  };

  const confirmClose = (trade: TradeLog) => {
    const price = Number(exitPrice);
    if (!(price > 0)) return;
    closeTrade(trade.id, price, exitReason);
    setClosingId(null);
    setExitPrice("");
    setExitReason(EXIT_REASONS[0]);
  };

  const handleDelete = (trade: TradeLog) => {
    if (window.confirm(`Delete paper trade ${trade.side} ${trade.symbol} qty ${trade.qty}? This cannot be undone.`)) {
      deleteTrade(trade.id);
      if (detailId === trade.id) setDetailId(null);
    }
  };

  const exportCsv = () => {
    const rows = visibleTrades.length ? visibleTrades : trades;
    if (!rows.length) {
      setFormError("No trades to export.");
      return;
    }
    const csv = tradesToCsv(rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `paper-trades-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setSuccessMessage(`Exported ${rows.length} paper trade(s) to CSV.`);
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
    () =>
      trades.filter((trade) => {
        if (filter === "all") return true;
        if (filter === "open" || filter === "closed") return trade.status === filter;
        return trade.source === filter;
      }),
    [trades, filter],
  );

  const detailTrade = detailId ? trades.find((trade) => trade.id === detailId) ?? null : null;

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
      label: "Instrument / View",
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
      label: "Long/Short",
      render: (row) => <span className={`pill ${row.side === "Buy" ? "pill--up" : "pill--down"}`}>{row.side === "Buy" ? "Long" : "Short"}</span>,
    },
    { key: "qty", label: "Qty", render: (row) => row.qty },
    { key: "entry", label: "Entry", render: (row) => formatINR(row.entry) },
    {
      key: "sl",
      label: "SL / Tight / Trail",
      render: (row) => (
        <span className="fno-symbol">
          <strong>{formatINR(row.stopLoss)}</strong>
          <span>
            tight {row.tightSl ? formatINR(row.tightSl) : "—"} · trail {row.trailingSl ? formatINR(row.trailingSl) : "—"}
          </span>
        </span>
      ),
    },
    {
      key: "targets",
      label: "Targets 1/2/3",
      render: (row) => (
        <span className="fno-symbol">
          <strong>{formatINR(row.target)}</strong>
          <span>
            {row.target2 ? formatINR(row.target2) : "—"} · {row.target3 ? formatINR(row.target3) : "—"}
          </span>
        </span>
      ),
    },
    { key: "rr", label: "R:R", render: (row) => (row.rr !== undefined ? row.rr.toFixed(2) : "—") },
    {
      key: "status",
      label: "Status / Exit",
      render: (row) => (
        <span className="fno-symbol">
          <span className={`pill ${row.status === "open" ? "pill--warn" : "pill--neutral"}`}>
            {row.status === "open" ? "Open" : `Closed @ ${formatINR(row.exit ?? 0)}`}
          </span>
          {row.status === "closed" && row.exitReason ? <span>{row.exitReason}</span> : null}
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
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setDetailId(detailId === row.id ? null : row.id)}
          >
            {detailId === row.id ? "Hide" : "Details"}
          </button>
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
                <select
                  className="inline-input"
                  aria-label={`Exit reason for ${row.symbol}`}
                  value={exitReason}
                  onChange={(event) => setExitReason(event.target.value)}
                >
                  {EXIT_REASONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </select>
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
                  setExitReason(EXIT_REASONS[0]);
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
            Simulated order pad with strict stop-loss side validation, risk-% limits and a persistent trade log for AI
            and Manual trades in the same format. No real orders can be placed.
          </p>
        </div>
        <div className="page-header__right page-header__right--status">
          <StatusDot />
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
            released in the left sidebar.
          </p>
        </section>
      ) : null}

      <div className="grid-2">
        <section className="card">
          <div className="card__header">
            <div>
              <h2>Paper Order Pad</h2>
              <p className="card__subtitle">
                AI and Manual trades share this exact format. Every field is validated before the trade is written to the
                log.
              </p>
            </div>
            <DataBadge />
          </div>
          <form className="provider-form" onSubmit={handleSubmit} noValidate>
            <label className="field">
              <span>Instrument</span>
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
              <span>Long / Short</span>
              <select
                value={side}
                onChange={(event) => {
                  const nextSide = event.target.value as TradeSide;
                  setSide(nextSide);
                  // Keep SL/targets on the correct side of entry when flipping direction.
                  const entryNum = Number(entry) || 0;
                  if (entryNum > 0) {
                    const risk = Math.abs(entryNum - (Number(stopLoss) || entryNum * 0.95)) || entryNum * 0.05;
                    const reward = Math.abs((Number(target) || entryNum * 1.1) - entryNum) || entryNum * 0.1;
                    setStopLoss((nextSide === "Buy" ? entryNum - risk : entryNum + risk).toFixed(2));
                    setTarget((nextSide === "Buy" ? entryNum + reward : entryNum - reward).toFixed(2));
                    setTarget2((nextSide === "Buy" ? entryNum + reward * 2 : entryNum - reward * 2).toFixed(2));
                    setTarget3((nextSide === "Buy" ? entryNum + reward * 3 : entryNum - reward * 3).toFixed(2));
                  }
                }}
              >
                <option value="Buy">Long (Buy)</option>
                <option value="Sell">Short (Sell)</option>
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
              <span>Entry</span>
              <input type="number" min={0.05} step="0.05" value={entry} onChange={(event) => setEntry(event.target.value)} />
            </label>
            <label className="field">
              <span>Stop loss (SL)</span>
              <input type="number" min={0.05} step="0.05" value={stopLoss} onChange={(event) => setStopLoss(event.target.value)} />
            </label>
            <label className="field">
              <span>Tight SL (optional)</span>
              <input type="number" min={0.05} step="0.05" value={tightSl} placeholder="Tighter stop" onChange={(event) => setTightSl(event.target.value)} />
            </label>
            <label className="field">
              <span>Trailing SL (optional)</span>
              <input type="number" min={0.05} step="0.05" value={trailingSl} placeholder="Trail level" onChange={(event) => setTrailingSl(event.target.value)} />
            </label>
            <label className="field">
              <span>Target 1</span>
              <input type="number" min={0.05} step="0.05" value={target} onChange={(event) => setTarget(event.target.value)} />
            </label>
            <label className="field">
              <span>Target 2 (optional)</span>
              <input type="number" min={0.05} step="0.05" value={target2} onChange={(event) => setTarget2(event.target.value)} />
            </label>
            <label className="field">
              <span>Target 3 (optional)</span>
              <input type="number" min={0.05} step="0.05" value={target3} onChange={(event) => setTarget3(event.target.value)} />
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
              <span>View / Setup</span>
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
              <span>Logical entry</span>
              <input type="text" value={logicalEntry} onChange={(event) => setLogicalEntry(event.target.value)} />
            </label>
            <label className="field provider-form__wide">
              <span>Trigger</span>
              <input type="text" value={trigger} onChange={(event) => setTrigger(event.target.value)} />
            </label>
            <label className="field provider-form__wide">
              <span>Warning</span>
              <input type="text" value={warning} onChange={(event) => setWarning(event.target.value)} />
            </label>
            <label className="field provider-form__wide">
              <span>Plan A</span>
              <input type="text" value={planA} onChange={(event) => setPlanA(event.target.value)} />
            </label>
            <label className="field provider-form__wide">
              <span>Plan B</span>
              <input type="text" value={planB} onChange={(event) => setPlanB(event.target.value)} />
            </label>
            <label className="field provider-form__wide">
              <span>If-Plan</span>
              <input type="text" value={ifPlan} onChange={(event) => setIfPlan(event.target.value)} />
            </label>
            <label className="field provider-form__wide">
              <span>Takeaway (filled on review)</span>
              <input type="text" value={takeaway} placeholder="What did this trade teach?" onChange={(event) => setTakeaway(event.target.value)} />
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
          <p className="card__footnote">
            AI-sourced trades get a dedupe key (instrument + timeframe + side + entry + setup); identical AI logs are
            skipped instead of duplicated.
          </p>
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
                  {side === "Buy" ? "Target 1 above entry" : "Target 1 below entry"}:{" "}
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
            formula="Risk = |entry − SL| · Reward = |target − entry| · R:R = Reward ÷ Risk · Win rate needed = Risk ÷ (Risk + Reward) × 100 · P&L = (exit − entry) × qty (Buy) / (entry − exit) × qty (Sell)"
            inputs={`Side ${side} · qty ${qty || "—"} · entry ${entry || "—"} · SL ${stopLoss || "—"} · target 1 ${target || "—"} · target 2 ${target2 || "—"} · target 3 ${target3 || "—"}`}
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
          <div className="page-header__right">
            <button type="button" className="btn-secondary" onClick={exportCsv} disabled={!trades.length}>
              Export CSV
            </button>
            <DataBadge />
          </div>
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
              { id: "AI", label: "AI", count: trades.filter((trade) => trade.source === "AI").length },
              { id: "Manual", label: "Manual", count: trades.filter((trade) => trade.source === "Manual").length },
            ]}
          />
        </div>

        {detailTrade ? (
          <div className="trade-detail">
            <div className="card__header">
              <div>
                <h3>
                  Trade detail · {detailTrade.source} {detailTrade.side} {detailTrade.symbol} ({detailTrade.timeframe})
                </h3>
                <p className="card__subtitle">
                  Opened {formatTime(detailTrade.createdAt)} · {detailTrade.status === "open" ? "Open" : `Closed @ ${formatINR(detailTrade.exit ?? 0)}`}
                  {detailTrade.status === "closed" && detailTrade.exitReason ? ` · ${detailTrade.exitReason}` : ""}
                </p>
              </div>
              <button type="button" className="btn-secondary btn-sm" onClick={() => setDetailId(null)}>
                Close details
              </button>
            </div>
            <dl className="trade-detail__grid">
              {[
                ["Instrument", detailTrade.symbol],
                ["View / Setup", detailTrade.setup],
                ["Setup View", detailTrade.setupView],
                ["Side", detailTrade.side === "Buy" ? "Long" : "Short"],
                ["Timeframe", detailTrade.timeframe],
                ["Qty", String(detailTrade.qty)],
                ["Entry", formatINR(detailTrade.entry)],
                ["SL", formatINR(detailTrade.stopLoss)],
                ["Tight SL", detailTrade.tightSl ? formatINR(detailTrade.tightSl) : "—"],
                ["Trailing SL", detailTrade.trailingSl ? formatINR(detailTrade.trailingSl) : "—"],
                ["Target 1", formatINR(detailTrade.target)],
                ["Target 2", detailTrade.target2 ? formatINR(detailTrade.target2) : "—"],
                ["Target 3", detailTrade.target3 ? formatINR(detailTrade.target3) : "—"],
                ["R:R", detailTrade.rr !== undefined ? detailTrade.rr.toFixed(2) : "—"],
                ["Trigger", detailTrade.trigger || "—"],
                ["Warning", detailTrade.warning || "—"],
                ["Plan A", detailTrade.planA || "—"],
                ["Plan B", detailTrade.planB || "—"],
                ["If-Plan", detailTrade.ifPlan || "—"],
                ["Takeaway", detailTrade.takeaway || "—"],
                ["Logical Entry", detailTrade.logicalEntry || "—"],
                ["Logic", detailTrade.logic || "—"],
                ["Note", detailTrade.note || "—"],
                ["Status", detailTrade.status],
                ["Exit", detailTrade.exit ? formatINR(detailTrade.exit) : "—"],
                ["Exit Reason", detailTrade.exitReason || "—"],
                ["P&L", detailTrade.pnl !== undefined ? `₹${detailTrade.pnl.toFixed(2)}` : "—"],
                ["Dedupe Key", detailTrade.dedupeKey || "—"],
              ].map(([label, value]) => (
                <div key={label} className="trade-detail__item">
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}

        <DataTable
          columns={columns}
          rows={visibleTrades}
          rowKey={(row) => row.id}
          minWidth={1240}
          ariaLabel="Paper trade logs"
          emptyMessage="No paper trades in this view. Open one from the order pad above."
        />
        <p className="card__footnote">
          Closing a trade stores the exit price and exit reason, then computes P&amp;L = (exit − entry) × qty for buys,
          (entry − exit) × qty for sells. Deleting asks for confirmation first. CSV export includes every trade-log field.
        </p>
      </section>
    </div>
  );
}
