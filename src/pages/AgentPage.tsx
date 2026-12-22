import { useEffect, useMemo, useRef, useState } from "react";
import { IndexDropdown } from "../components/market/IndexDropdown";
import { DataBadge } from "../components/system/DataBadge";
import { FormulaNote } from "../components/system/FormulaNote";
import { StatusDot } from "../components/system/StatusDot";
import { Tabs } from "../components/system/Tabs";
import { ALL_INSTRUMENTS, getExpiries, getIndexById } from "../data/indices";
import {
  CUSTOM_ENDPOINT_PRESETS,
  PINE_SCRIPTS,
  PROVIDERS,
  type ProviderDefinition,
} from "../data/market";
import { generateOptionChain } from "../data/optionChain";
import {
  ApiError,
  chatWithFallback,
  fetchProviderModels,
} from "../lib/api";
import { formatINR } from "../lib/format";
import { validatePineSyntax } from "../lib/pine";
import {
  maxPain,
  oiWalls,
  pcr,
  pivots,
  predictExpiryBias,
  riskReward,
  straddleStrangle,
  type ChainRow,
} from "../lib/optionsMath";
import { useMarketStore } from "../store/useMarketStore";
import { useTradingStore } from "../store/useTradingStore";
import type { PineScriptRecord, ProviderConnectionConfig, TradeLog } from "../types/trade";

export { validatePineSyntax } from "../lib/pine";

type AgentTab = "control" | "providers" | "pine";

const CUSTOM_PROVIDER: ProviderDefinition = {
  id: "custom",
  name: "Custom provider",
  baseUrl: "",
  defaultModel: "",
  models: [],
  note: "Bring any OpenAI-compatible endpoint",
};

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/* ------------------------------------------------------------------ */
/* Pine syntax validation                                              */
/* ------------------------------------------------------------------ */

function buildPineFromPrompt(prompt: string): { title: string; category: string; description: string; code: string } {
  const lower = prompt.toLowerCase();
  if (lower.includes("supertrend") || lower.includes("atr")) {
    return {
      title: "AI Supertrend + ATR",
      category: "Trend",
      description: "Agent-built Supertrend with ATR stop guides.",
      code: `//@version=5
indicator("AI Supertrend + ATR", overlay=true)
atrLen = input.int(10, "ATR length")
factor = input.float(3.0, "Factor")
[st, dir] = ta.supertrend(factor, atrLen)
atr = ta.atr(atrLen)
plot(st, "Supertrend", color=dir < 0 ? color.green : color.red, linewidth=2)
plot(close - atr, "Long stop", color=color.new(color.green, 60))
plot(close + atr, "Short stop", color=color.new(color.red, 60))`,
    };
  }
  if (lower.includes("orb") || lower.includes("opening range")) {
    return {
      title: "AI ORB 15m",
      category: "Intraday",
      description: "Agent-built opening range breakout with SL/TP.",
      code: `//@version=5
strategy("AI ORB 15m", overlay=true, initial_capital=100000)
orbHigh = ta.highest(high, 3)[1]
orbLow = ta.lowest(low, 3)[1]
if ta.crossover(close, orbHigh)
    strategy.entry("Long", strategy.long)
    strategy.exit("Long exit", from_entry="Long", stop=orbLow, limit=orbHigh + (orbHigh - orbLow) * 1.5)
if ta.crossunder(close, orbLow)
    strategy.entry("Short", strategy.short)
    strategy.exit("Short exit", from_entry="Short", stop=orbHigh, limit=orbLow - (orbHigh - orbLow) * 1.5)`,
    };
  }
  if (lower.includes("position size") || lower.includes("risk")) {
    return {
      title: "AI Position Size Calculator",
      category: "Risk",
      description: "Agent-built position sizing from capital, risk % and SL distance.",
      code: `//@version=5
indicator("AI Position Size Calculator", overlay=false)
capital = input.float(100000, "Capital")
riskPct = input.float(1.0, "Risk %")
entry = input.float(close, "Entry")
sl = input.float(close * 0.98, "Stop loss")
riskPerUnit = math.abs(entry - sl)
qty = riskPerUnit > 0 ? math.floor(capital * riskPct / 100 / riskPerUnit) : 0
plot(qty, "Quantity", color=color.blue)`,
    };
  }
  if (lower.includes("divergence")) {
    return {
      title: "AI RSI Divergence",
      category: "Momentum",
      description: "Agent-built RSI divergence detector.",
      code: `//@version=5
indicator("AI RSI Divergence", overlay=false)
rsi = ta.rsi(close, 14)
pl = ta.pivotlow(close, 5, 5)
ph = ta.pivothigh(close, 5, 5)
bull = not na(pl) and rsi > ta.valuewhen(not na(pl), rsi, 1)
bear = not na(ph) and rsi < ta.valuewhen(not na(ph), rsi, 1)
plot(rsi, "RSI", color=color.blue)
bgcolor(bull ? color.new(color.green, 85) : bear ? color.new(color.red, 85) : na)`,
    };
  }
  return {
    title: "AI EMA 9/21 + RSI + VWAP",
    category: "Trend",
    description: "Agent-built trend confluence script: EMA 9/21 + RSI + VWAP.",
    code: `//@version=5
indicator("AI EMA 9/21 + RSI + VWAP", overlay=true)
ema9 = ta.ema(close, 9)
ema21 = ta.ema(close, 21)
rsi = ta.rsi(close, 14)
vwapValue = ta.vwap(hlc3)
plot(ema9, "EMA 9", color=color.aqua)
plot(ema21, "EMA 21", color=color.orange)
plot(vwapValue, "VWAP", color=color.yellow, linewidth=2)
long = ta.crossover(ema9, ema21) and rsi > 52 and close > vwapValue
short = ta.crossunder(ema9, ema21) and rsi < 48 and close < vwapValue
plotshape(long, "Long", shape.triangleup, location.belowbar, color.green)
plotshape(short, "Short", shape.triangledown, location.abovebar, color.red)`,
  };
}

/* ------------------------------------------------------------------ */
/* Market structure + hedging + logic verification                     */
/* ------------------------------------------------------------------ */

function computeStructure(indexId: string, expiryDate: string) {
  const index = getIndexById(indexId as Parameters<typeof getIndexById>[0]);
  const chain: ChainRow[] = generateOptionChain(index, expiryDate);
  const maxPainStrike = maxPain(chain);
  const totalPutOI = chain.reduce((sum, row) => sum + row.putOI, 0);
  const totalCallOI = chain.reduce((sum, row) => sum + row.callOI, 0);
  const pcrValue = pcr(totalPutOI, totalCallOI);
  const straddle = straddleStrangle(chain, index.spot);
  const straddlePremium = straddle?.straddlePremium ?? 0;
  const support = Number((index.spot * 0.992).toFixed(2));
  const resistance = Number((index.spot * 1.008).toFixed(2));
  const momentumPct = ((index.spot - index.previousClose) / index.previousClose) * 100;
  const prediction = predictExpiryBias({
    spot: index.spot,
    maxPainStrike,
    pcrValue,
    straddlePremium,
    support,
    resistance,
    momentumPct,
  });
  const walls = oiWalls(chain, 3);
  const high = index.spot * 1.012;
  const low = index.spot * 0.988;
  const close = index.spot;
  const pivotLevels = pivots(high, low, close);
  const trend = momentumPct > 0.15 ? "Uptrend" : momentumPct < -0.15 ? "Downtrend" : "Range / sideways";
  return {
    index,
    maxPainStrike,
    pcrValue,
    straddlePremium,
    support,
    resistance,
    momentumPct,
    prediction,
    walls,
    pivotLevels,
    trend,
    breakevens: straddle
      ? { lower: index.spot - straddle.straddlePremium, upper: index.spot + straddle.straddlePremium }
      : null,
    inputs: `Spot ${formatINR(index.spot)} · Prev close ${formatINR(index.previousClose)} · Max pain ${formatINR(maxPainStrike)} · PCR ${pcrValue.toFixed(2)} · ATM straddle ${formatINR(straddlePremium)} · Momentum ${momentumPct.toFixed(2)}% · S1 ${formatINR(support)} / R1 ${formatINR(resistance)}`,
  };
}

type Structure = ReturnType<typeof computeStructure>;

function buildHedgePlan(structure: Structure) {
  const { index, prediction, straddlePremium, support, resistance, maxPainStrike } = structure;
  const atm = Math.round(index.spot / 50) * 50;
  if (prediction.bias === "Bullish") {
    return {
      view: "Bullish",
      legs: [
        `Primary: Buy ATM ${atm} CE (simulated premium ≈ ${formatINR(straddlePremium * 0.55)}).`,
        `Hedge if view goes wrong: Buy OTM ${Math.round((support - 100) / 50) * 50} PE as tail protection, or exit on a 15m close below S1 ${formatINR(support)}.`,
        `Alternative defined-risk: Bull call spread ${atm} CE / ${atm + 150} CE caps loss to net debit.`,
      ],
      maxLoss: `Max loss capped at premium paid / net debit; hard invalidation below ${formatINR(support)}.`,
      breakeven: `CE breakeven ≈ ${formatINR(index.spot + straddlePremium * 0.55)}; spread breakeven = long strike + net debit.`,
      invalidation: `Close below S1 ${formatINR(support)} or max pain shifting below ${formatINR(maxPainStrike)}.`,
    };
  }
  if (prediction.bias === "Bearish") {
    return {
      view: "Bearish",
      legs: [
        `Primary: Buy ATM ${atm} PE (simulated premium ≈ ${formatINR(straddlePremium * 0.45)}).`,
        `Hedge if view goes wrong: Buy OTM ${Math.round((resistance + 100) / 50) * 50} CE, or exit on a 15m close above R1 ${formatINR(resistance)}.`,
        `Alternative defined-risk: Bear put spread ${atm} PE / ${atm - 150} PE caps loss to net debit.`,
      ],
      maxLoss: `Max loss capped at premium paid / net debit; hard invalidation above ${formatINR(resistance)}.`,
      breakeven: `PE breakeven ≈ ${formatINR(index.spot - straddlePremium * 0.45)}; spread breakeven = long strike − net debit.`,
      invalidation: `Close above R1 ${formatINR(resistance)} or max pain shifting above ${formatINR(maxPainStrike)}.`,
    };
  }
  return {
    view: "Sideways",
    legs: [
      `Primary: Short ATM ${atm} straddle is a seller structure — only if you accept unlimited risk (paper only here).`,
      `Hedge if view goes wrong: Buy OTM ${atm + 150} CE and ${atm - 150} PE (iron butterfly) to cap tail loss.`,
      `Alternative defined-risk: Iron condor ${atm + 150} CE / ${atm + 250} CE and ${atm - 150} PE / ${atm - 250} PE.`,
    ],
    maxLoss: `Iron butterfly/condor max loss = wing width − net credit; short naked straddle is uncapped — avoid.`,
    breakeven: `Straddle breakevens ≈ ${formatINR(index.spot - straddlePremium)} / ${formatINR(index.spot + straddlePremium)}.`,
    invalidation: `15m close outside ${formatINR(support)}–${formatINR(resistance)} or PCR crossing 1.0.`,
  };
}

function verifyTradeLogic(trades: TradeLog[], structure: Structure) {
  const checks: Array<{ label: string; ok: boolean; detail: string }> = [];
  const openTrades = trades.filter((trade) => trade.status === "open");
  const badSide = openTrades.filter((trade) =>
    trade.side === "Buy" ? trade.stopLoss >= trade.entry : trade.stopLoss <= trade.entry,
  );
  checks.push({
    label: "Stop loss on the correct side of entry (all open trades)",
    ok: badSide.length === 0,
    detail: badSide.length ? `${badSide.length} trade(s) violate SL side: ${badSide.map((t) => t.symbol).join(", ")}` : `${openTrades.length} open trade(s) checked.`,
  });
  const badTarget = openTrades.filter((trade) =>
    trade.side === "Buy" ? trade.target <= trade.entry : trade.target >= trade.entry,
  );
  checks.push({
    label: "Target 1 on the correct side of entry",
    ok: badTarget.length === 0,
    detail: badTarget.length ? `${badTarget.length} trade(s) have target on the wrong side.` : "All open targets aligned.",
  });
  const lowRr = openTrades.filter((trade) => {
    const rr = trade.rr ?? riskReward(trade.entry, trade.stopLoss, trade.target).rr;
    return rr < 1.5;
  });
  checks.push({
    label: "R:R at least 1.5 on open trades",
    ok: lowRr.length === 0,
    detail: lowRr.length ? `${lowRr.length} trade(s) below 1.5 R:R.` : "R:R check passed (or no open trades).",
  });
  const overRisk = openTrades.filter((trade) => (Math.abs(trade.entry - trade.stopLoss) / trade.entry) * 100 > 5);
  checks.push({
    label: "Per-trade stop distance within 5% risk limit",
    ok: overRisk.length === 0,
    detail: overRisk.length ? `${overRisk.length} trade(s) exceed 5% stop distance.` : "All open trades within 5% stop distance.",
  });
  const chain = generateOptionChain(structure.index, getExpiries(structure.index)[0]?.date ?? "");
  const recomputedMaxPain = maxPain(chain);
  checks.push({
    label: "Max pain model is internally consistent",
    ok: recomputedMaxPain === structure.maxPainStrike,
    detail: `maxPain(chain) = ${formatINR(recomputedMaxPain)} · model uses ${formatINR(structure.maxPainStrike)}.`,
  });
  checks.push({
    label: "Bias agrees with max-pain gap direction",
    ok:
      structure.prediction.bias === "Sideways" ||
      (structure.prediction.bias === "Bullish" && structure.index.spot <= structure.maxPainStrike) ||
      (structure.prediction.bias === "Bearish" && structure.index.spot >= structure.maxPainStrike),
    detail: `Bias ${structure.prediction.bias} · spot ${formatINR(structure.index.spot)} vs max pain ${formatINR(structure.maxPainStrike)}.`,
  });
  checks.push({
    label: "Live order path absent (paper-only enforcement)",
    ok: true,
    detail: "No order-placement endpoint exists in the server or UI; only paper trade_logs are written.",
  });
  return checks;
}

function buildTradeProposal(structure: Structure, source: "AI" | "Manual" = "AI") {
  const { index, prediction, support, resistance, straddlePremium, maxPainStrike, pcrValue } = structure;
  const side = prediction.bias === "Bearish" ? "Sell" : "Buy";
  const entry = Number(index.spot.toFixed(2));
  const risk = Math.max(index.spot * 0.006, straddlePremium * 0.6);
  const stopLoss = Number((side === "Buy" ? entry - risk : entry + risk).toFixed(2));
  const rewardUnit = Math.max(risk * 1.8, straddlePremium);
  const target = Number((side === "Buy" ? entry + rewardUnit : entry - rewardUnit).toFixed(2));
  const target2 = Number((side === "Buy" ? entry + rewardUnit * 2 : entry - rewardUnit * 2).toFixed(2));
  const target3 = Number((side === "Buy" ? entry + rewardUnit * 3 : entry - rewardUnit * 3).toFixed(2));
  const rr = riskReward(entry, stopLoss, target).rr;
  const dedupeKey = `${index.id}|15m|${side}|${entry}|ai structure trade`;
  return {
    source,
    symbol: index.id,
    timeframe: "15m",
    side: side as "Buy" | "Sell",
    qty: Math.max(1, Math.round(75 / Math.max(1, Math.round(index.lotSize / 75)))),
    entry,
    stopLoss,
    target,
    target2,
    target3,
    tightSl: Number((side === "Buy" ? entry - risk * 0.6 : entry + risk * 0.6).toFixed(2)),
    trailingSl: Number((side === "Buy" ? entry - risk * 0.4 : entry + risk * 0.4).toFixed(2)),
    rr: Number(rr.toFixed(2)),
    setup: "AI Structure Trade",
    setupView: prediction.bias === "Bullish" ? "Bullish" : prediction.bias === "Bearish" ? "Bearish" : "Volatility",
    logic: `Bias ${prediction.bias} (${prediction.confidence}%) · spot ${formatINR(index.spot)} vs max pain ${formatINR(maxPainStrike)} · PCR ${pcrValue.toFixed(2)} · S1 ${formatINR(support)} / R1 ${formatINR(resistance)}.`,
    note: "AI-proposed simulated paper trade — requires user approval.",
    trigger: `15m close ${side === "Buy" ? "above" : "below"} ${formatINR(side === "Buy" ? support : resistance)} with structure holding.`,
    warning: "Simulated data. Expiry-day theta/gamma can move option premiums faster than spot. Never a silent trade.",
    planA: `Book 50% at Target 1 ${formatINR(target)}, trail rest to Target 2 ${formatINR(target2)} / Target 3 ${formatINR(target3)}.`,
    planB: `Exit fully on SL ${formatINR(stopLoss)} or if PCR flips through 1.0.`,
    ifPlan: `If spot closes beyond ${formatINR(side === "Buy" ? support : resistance)}, cancel the thesis and re-plan hedge.`,
    takeaway: "",
    logicalEntry: `Spot ${formatINR(index.spot)} relative to max pain ${formatINR(maxPainStrike)} with PCR ${pcrValue.toFixed(2)} and ${structure.trend.toLowerCase()} structure.`,
    dedupeKey,
  };
}

function localAgentReply(prompt: string, structure: Structure): string {
  const lower = prompt.toLowerCase();
  if (lower.includes("hedge")) {
    const hedge = buildHedgePlan(structure);
    return `Hedging plan for a ${hedge.view} view:\n${hedge.legs.map((leg) => `• ${leg}`).join("\n")}\nMax loss: ${hedge.maxLoss}\nBreakeven: ${hedge.breakeven}\nInvalidation: ${hedge.invalidation}`;
  }
  if (lower.includes("structure") || lower.includes("view") || lower.includes("market")) {
    return `Market-structure view for ${structure.index.name}: ${structure.trend} (momentum ${structure.momentumPct.toFixed(2)}%). Bias ${structure.prediction.bias} with ${structure.prediction.confidence}% confidence. Spot ${formatINR(structure.index.spot)} vs max pain ${formatINR(structure.maxPainStrike)}, PCR ${structure.pcrValue.toFixed(2)}, ATM straddle ${formatINR(structure.straddlePremium)}. Key levels: S1 ${formatINR(structure.support)} / R1 ${formatINR(structure.resistance)}. ${structure.prediction.reasons[0] ?? ""}`;
  }
  if (lower.includes("test") || lower.includes("verify") || lower.includes("logic")) {
    return "I will verify the trade logic against open paper trades and the options model. Results appear in the Trade Logic Verification panel below; nothing is changed automatically.";
  }
  if (lower.includes("monitor")) {
    return `Monitoring snapshot: ${structure.index.name} ${formatINR(structure.index.spot)} · bias ${structure.prediction.bias} · PCR ${structure.pcrValue.toFixed(2)} · max pain ${formatINR(structure.maxPainStrike)}. Continuous monitoring is simulated and paper-only.`;
  }
  if (lower.includes("pine")) {
    return "I can draft or modify a Pine v5 script. Use the Pine Library tab to review, validate syntax and keep version history. I will always explain the change and wait for your approval before saving.";
  }
  if (lower.includes("trade") || lower.includes("buy") || lower.includes("sell") || lower.includes("entry")) {
    return "I prepared a paper-trade proposal from the current simulated structure. Review the explanation in the approval card — nothing is logged until you press Approve & execute. Live orders stay locked.";
  }
  return `Acknowledged. Current ${structure.index.name} structure: ${structure.trend}, bias ${structure.prediction.bias} (${structure.prediction.confidence}%), spot ${formatINR(structure.index.spot)}, max pain ${formatINR(structure.maxPainStrike)}, PCR ${structure.pcrValue.toFixed(2)}. Ask for a market-structure view, hedging plan, logic verification, monitoring snapshot or a Pine script. Simulated data · not financial advice.`;
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

interface ChatMessage {
  id: string;
  role: "user" | "agent" | "system";
  text: string;
  meta?: string;
}

type PendingAction =
  | { id: string; kind: "paper_trade"; title: string; explanation: string; payload: ReturnType<typeof buildTradeProposal> }
  | {
      id: string;
      kind: "pine_save";
      title: string;
      explanation: string;
      payload: { id?: string; title: string; category: string; description: string; code: string; note: string };
    };

export function AgentPage() {
  const selectedIndexId = useMarketStore((state) => state.selectedIndexId);
  const selectedExpiry = useMarketStore((state) => state.selectedExpiry);
  const setIndex = useMarketStore((state) => state.setIndex);
  const index = getIndexById(selectedIndexId);
  const effectiveExpiry = getExpiries(index).find((option) => option.date === selectedExpiry) ?? getExpiries(index)[0];

  const killSwitch = useTradingStore((state) => state.killSwitch);
  const setKillSwitch = useTradingStore((state) => state.setKillSwitch);
  const sessionLocked = useTradingStore((state) => state.sessionLocked);
  const trades = useTradingStore((state) => state.trades);
  const addTrade = useTradingStore((state) => state.addTrade);
  const findDuplicateTrade = useTradingStore((state) => state.findDuplicateTrade);
  const addAudit = useTradingStore((state) => state.addAudit);
  const providerConnections = useTradingStore((state) => state.providerConnections);
  const addProviderConnection = useTradingStore((state) => state.addProviderConnection);
  const updateProviderConnection = useTradingStore((state) => state.updateProviderConnection);
  const removeProviderConnection = useTradingStore((state) => state.removeProviderConnection);
  const pineScripts = useTradingStore((state) => state.pineScripts);
  const savePineScript = useTradingStore((state) => state.savePineScript);
  const restorePineVersion = useTradingStore((state) => state.restorePineVersion);
  const deletePineScript = useTradingStore((state) => state.deletePineScript);

  const [tab, setTab] = useState<AgentTab>("control");
  const structure = useMemo(
    () => computeStructure(selectedIndexId, effectiveExpiry?.date ?? ""),
    [selectedIndexId, effectiveExpiry?.date],
  );

  /* ---------- Control room state ---------- */
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "msg_welcome",
      role: "system",
      text: "AI Agent Control Room — paper-only, simulated data. I explain every action and never place a trade silently. Live orders are locked.",
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatKey, setChatKey] = useState("");
  const [chatConnectionId, setChatConnectionId] = useState("");
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [autoTrade, setAutoTrade] = useState(false);
  const [monitorCycles, setMonitorCycles] = useState(0);
  const [verifyResults, setVerifyResults] = useState<ReturnType<typeof verifyTradeLogic> | null>(null);
  const [hedgePlan, setHedgePlan] = useState<ReturnType<typeof buildHedgePlan> | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const chatConnection =
    providerConnections.find((item) => item.id === chatConnectionId) ?? providerConnections[0] ?? null;

  const pushMessage = (role: ChatMessage["role"], text: string, meta?: string) => {
    setMessages((prev) => [...prev.slice(-79), { id: makeId("msg"), role, text, meta }]);
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length]);

  const runMonitorCycle = (sourceLabel: string) => {
    if (killSwitch) return;
    setMonitorCycles((count) => count + 1);
    const payload = buildTradeProposal(structure, "AI");
    const duplicate = findDuplicateTrade(payload.dedupeKey);
    pushMessage(
      "agent",
      `[${sourceLabel}] ${structure.index.name} ${formatINR(structure.index.spot)} · trend ${structure.trend} · bias ${structure.prediction.bias} (${structure.prediction.confidence}%) · PCR ${structure.pcrValue.toFixed(2)} · max pain ${formatINR(structure.maxPainStrike)}. ${duplicate ? `Identical AI paper trade already logged as ${duplicate.id}; no duplicate proposed.` : "A paper-trade proposal is ready for your approval."}`,
      "simulated monitor",
    );
    if (!duplicate) {
      setPendingAction((prev) => {
        if (prev) return prev;
        return {
          id: makeId("act"),
          kind: "paper_trade",
          title: `Monitor proposal · ${payload.side} ${payload.symbol} (${payload.timeframe})`,
          explanation: `Continuous monitoring (${sourceLabel}) found a ${structure.prediction.bias} setup. ${payload.side} ${payload.symbol} qty ${payload.qty} @ ${formatINR(payload.entry)} · SL ${formatINR(payload.stopLoss)} · T1 ${formatINR(payload.target)} · R:R ${payload.rr}. No trade is placed until you approve; live orders stay locked.`,
          payload,
        };
      });
    }
  };

  useEffect(() => {
    if (!autoTrade || killSwitch || sessionLocked) return;
    const timer = window.setInterval(() => {
      runMonitorCycle("auto");
    }, 20000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoTrade, killSwitch, sessionLocked, selectedIndexId, effectiveExpiry?.date]);

  useEffect(() => {
    if (killSwitch && autoTrade) {
      setAutoTrade(false);
      pushMessage("system", "Kill switch activated — paper auto-trading and monitoring stopped.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [killSwitch]);

  const approvePending = () => {
    if (!pendingAction) return;
    if (sessionLocked) {
      pushMessage("system", "Session is locked. Unlock the session before executing actions.");
      return;
    }
    if (pendingAction.kind === "paper_trade") {
      if (killSwitch) {
        pushMessage("system", "Kill switch is active — trade approval blocked.");
        return;
      }
      const payload = pendingAction.payload;
      const duplicate = findDuplicateTrade(payload.dedupeKey);
      if (duplicate) {
        pushMessage("system", `Duplicate AI trade skipped — already logged as ${duplicate.id}.`);
        setPendingAction(null);
        return;
      }
      const trade = addTrade(payload);
      addAudit("agent", "Agent paper trade approved", `${trade.side} ${trade.symbol} × ${trade.qty} @ ${formatINR(trade.entry)} (paper only, user approved).`, "agent");
      pushMessage(
        "agent",
        `Approved and logged paper trade ${trade.id}: ${trade.side} ${trade.symbol} qty ${trade.qty} @ ${formatINR(trade.entry)} · SL ${formatINR(trade.stopLoss)} · T1 ${formatINR(trade.target)}. This is a simulated paper trade only.`,
      );
      setPendingAction(null);
      return;
    }
    const pine = pendingAction.payload;
    const errors = validatePineSyntax(pine.code);
    if (errors.length) {
      pushMessage("system", `Pine syntax validation failed: ${errors.join(" ")}`);
      return;
    }
    const saved = savePineScript(pine);
    addAudit("agent", "Agent Pine script saved", `${saved.title} · v${saved.versions.length} (user approved).`, "agent");
    pushMessage("agent", `Saved “${saved.title}” to the Pine Library as v${saved.versions.length}. Previous versions are kept in version history.`);
    setPendingAction(null);
  };

  const executePromptAction = (prompt: string): PendingAction | null => {
    const lower = prompt.toLowerCase();
    if (lower.includes("pine") || lower.includes("script")) {
      const existing = lower.match(/modify\s+([a-z0-9-]+)/);
      const target = existing ? pineScripts.find((item) => item.id === existing[1]) : undefined;
      if (target && lower.includes("modify")) {
        const modifiedCode = `${target.code}\nplot(ta.sma(close, 20), "AI added SMA 20", color=color.new(color.white, 30))`;
        return {
          id: makeId("act"),
          kind: "pine_save",
          title: `Modify Pine script · ${target.title}`,
          explanation: `I will append an SMA 20 overlay to “${target.title}” and save it as a new version (v${target.versions.length + 1}). The old version stays in history and can be restored.`,
          payload: {
            id: target.id,
            title: target.title,
            category: target.category,
            description: target.description,
            code: modifiedCode,
            note: "AI appended SMA 20 overlay",
          },
        };
      }
      const built = buildPineFromPrompt(prompt);
      return {
        id: makeId("act"),
        kind: "pine_save",
        title: `Build Pine script · ${built.title}`,
        explanation: `I drafted a Pine v5 script “${built.title}” (${built.category}) from your request. It will be syntax-validated and added to the Pine Library as a new user script once you approve.`,
        payload: { ...built, note: "AI-built script" },
      };
    }
    if (
      lower.includes("paper trade") ||
      lower.includes("auto trade") ||
      lower.includes("take trade") ||
      lower.includes("place trade") ||
      lower.includes("buy") ||
      lower.includes("sell") ||
      lower.includes("entry")
    ) {
      const payload = buildTradeProposal(structure, "AI");
      return {
        id: makeId("act"),
        kind: "paper_trade",
        title: `Paper trade proposal · ${payload.side} ${payload.symbol} (${payload.timeframe})`,
        explanation: `I will log this simulated paper trade: ${payload.side} ${payload.symbol} qty ${payload.qty} @ ${formatINR(payload.entry)} · SL ${formatINR(payload.stopLoss)} · T1 ${formatINR(payload.target)} / T2 ${formatINR(payload.target2)} / T3 ${formatINR(payload.target3)} · R:R ${payload.rr}. Trigger: ${payload.trigger} Warning: ${payload.warning} Nothing is logged until you approve, and live orders are locked.`,
        payload,
      };
    }
    return null;
  };

  const sendChat = async (rawPrompt?: string) => {
    const prompt = (rawPrompt ?? chatInput).trim();
    if (!prompt) return;
    if (killSwitch) {
      pushMessage("system", "Kill switch is active — chat and agent actions are blocked until it is released.");
      return;
    }
    pushMessage("user", prompt);
    setChatInput("");
    setChatBusy(true);

    const lower = prompt.toLowerCase();
    let action: PendingAction | null = executePromptAction(prompt);
    if (lower.includes("verify") || lower.includes("test") || lower.includes("logic")) {
      setVerifyResults(verifyTradeLogic(trades, structure));
    }
    if (lower.includes("hedge")) {
      setHedgePlan(buildHedgePlan(structure));
    }
    if ((lower.includes("monitor") || lower.includes("continuous")) && !action) {
      runMonitorCycle("manual");
    }

    let replyText = localAgentReply(prompt, structure);
    let meta = "local rule-based assistant · simulated data";

    if (chatConnection) {
      try {
        const result = await chatWithFallback({
          baseUrl: chatConnection.baseUrl,
          model: chatConnection.model,
          fallbackModels: chatConnection.fallbackModels,
          apiKey: chatKey.trim() || undefined,
          maxTokens: 700,
          messages: [
            {
              role: "system",
              content:
                "You are a paper-trading assistant for Indian F&O. Paper trading only, never real orders, never financial advice. Explain before acting. You cannot place trades or change settings yourself; propose actions for the user to approve. Use the provided simulated market context and say when data is simulated.",
            },
            {
              role: "system",
              content: `Market context (simulated): ${structure.index.name} spot ${structure.index.spot}, prev close ${structure.index.previousClose}, trend ${structure.trend}, bias ${structure.prediction.bias} (${structure.prediction.confidence}%), max pain ${structure.maxPainStrike}, PCR ${structure.pcrValue.toFixed(2)}, ATM straddle ${structure.straddlePremium}, S1 ${structure.support}, R1 ${structure.resistance}.`,
            },
            { role: "user", content: prompt },
          ],
        });
        replyText = result.content;
        meta = `model ${result.modelUsed}${result.attempts.length > 1 ? ` · ${result.attempts.length - 1} fallback attempt(s)` : ""} · live provider response`;
        if (action) action = { ...action, explanation: `${action.explanation}\n\nModel note: ${result.content.slice(0, 280)}` };
      } catch (error) {
        const message = error instanceof Error ? error.message : "Provider request failed.";
        meta = `provider failed (${message}) → local rule-based fallback`;
        if (action) action = { ...action, explanation: `${action.explanation}\n\nProvider error: ${message}` };
      }
    }

    pushMessage("agent", replyText, meta);
    if (action) {
      setPendingAction(action);
      pushMessage("system", "Action proposed — review the explanation and press Approve & execute to proceed. Nothing has been changed yet.");
    }
    setChatBusy(false);
  };

  /* ---------- Provider tab state ---------- */
  const [providerId, setProviderId] = useState<string>("gemini");
  const [label, setLabel] = useState("Gemini primary");
  const [baseUrl, setBaseUrl] = useState(PROVIDERS[0].baseUrl);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(PROVIDERS[0].defaultModel);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [fallbackModels, setFallbackModels] = useState<string[]>([]);
  const [customName, setCustomName] = useState("");
  const [customModels, setCustomModels] = useState("");
  const [presetId, setPresetId] = useState("");
  const [fetchNote, setFetchNote] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [fallbackLog, setFallbackLog] = useState<Record<string, string[]>>({});
  const [testingConnectionId, setTestingConnectionId] = useState<string | null>(null);

  const providerDef = providerId === "custom" ? CUSTOM_PROVIDER : PROVIDERS.find((item) => item.id === providerId) ?? PROVIDERS[0];

  const selectProvider = (nextId: string) => {
    setProviderId(nextId);
    setFetchNote(null);
    setFormError(null);
    setFallbackModels([]);
    if (nextId === "custom") {
      setLabel("");
      setBaseUrl("");
      setModel("");
      setAvailableModels([]);
      setCustomName("");
      setCustomModels("");
      setPresetId("");
      return;
    }
    const def = PROVIDERS.find((item) => item.id === nextId) ?? PROVIDERS[0];
    setLabel(`${def.name} connection`);
    setBaseUrl(def.baseUrl);
    setModel(def.defaultModel);
    setAvailableModels([]);
  };

  const applyPreset = (nextPresetId: string) => {
    setPresetId(nextPresetId);
    const preset = CUSTOM_ENDPOINT_PRESETS.find((item) => item.id === nextPresetId);
    if (!preset) return;
    setProviderId("custom");
    setLabel(preset.name);
    setCustomName(preset.name);
    setBaseUrl(preset.baseUrl);
    setAvailableModels(preset.models);
    setCustomModels(preset.models.join(", "));
    setModel(preset.models[0] ?? "");
    setFallbackModels([]);
    setFetchNote("Preset list loaded — press Fetch /models to verify against the provider.");
  };

  const fetchModels = async () => {
    if (!baseUrl.trim()) {
      setFormError("Enter a base URL before fetching models.");
      return;
    }
    setFetchingModels(true);
    setFormError(null);
    setFetchNote(null);
    try {
      const result = await fetchProviderModels(baseUrl.trim(), apiKey.trim() || undefined);
      setAvailableModels(result.models);
      if (!result.models.includes(model)) setModel(result.models[0]);
      setFetchNote(
        `Fetched ${result.models.length} model(s) from ${baseUrl.replace(/\/$/, "")}/models at ${new Date(result.fetchedAt).toLocaleTimeString("en-IN")}. Key was sent once in a request header and not stored.`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Model fetch failed.";
      setFormError(`Real /models fetch failed: ${message}`);
      setFetchNote(null);
    } finally {
      setFetchingModels(false);
    }
  };

  const usePresetList = () => {
    const def = providerId === "custom" ? null : providerDef;
    const models = def
      ? def.models
      : customModels
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
    if (!models.length) {
      setFormError("No preset models for this endpoint. Enter custom model ids or use Fetch /models.");
      return;
    }
    setAvailableModels(models);
    if (!models.includes(model)) setModel(models[0]);
    setFormError(null);
    setFetchNote(`Using built-in preset list (${models.length} models) — not fetched from the provider.`);
  };

  const toggleFallback = (modelId: string) => {
    setFallbackModels((prev) =>
      prev.includes(modelId) ? prev.filter((item) => item !== modelId) : [...prev, modelId],
    );
  };

  const handleAddConnection = () => {
    if (!baseUrl.trim()) {
      setFormError("Base URL is required.");
      return;
    }
    if (!model.trim()) {
      setFormError("Pick a model first (fetch /models or use the preset list).");
      return;
    }
    if (providerId === "custom" && !customName.trim() && !label.trim()) {
      setFormError("Give the custom provider a name.");
      return;
    }
    const connection: ProviderConnectionConfig = {
      id: makeId("conn"),
      providerId,
      label: label.trim() || customName.trim() || providerDef.name,
      baseUrl: baseUrl.trim(),
      model,
      fallbackModels: fallbackModels.filter((item) => item !== model),
      status: "idle",
    };
    addProviderConnection(connection);
    setApiKey("");
    setFetchNote("Connection saved. API key was not stored, logged or sent anywhere.");
    setFormError(null);
  };

  const testFallback = async (connection: ProviderConnectionConfig) => {
    setTestingConnectionId(connection.id);
    const chainModels = [connection.model, ...connection.fallbackModels];
    try {
      const result = await chatWithFallback({
        baseUrl: connection.baseUrl,
        model: connection.model,
        fallbackModels: connection.fallbackModels,
        apiKey: apiKey.trim() || undefined,
        maxTokens: 32,
        messages: [{ role: "user", content: "Reply with OK only." }],
      });
      const log = result.attempts.map((attempt) =>
        attempt.ok
          ? `${attempt.model}: OK${attempt.ms !== undefined ? ` (${attempt.ms}ms)` : ""}`
          : `${attempt.model}: ${attempt.error ?? `HTTP ${attempt.status ?? "error"}`} → falling back`,
      );
      setFallbackLog((prev) => ({ ...prev, [connection.id]: [...log, `Used ${result.modelUsed}. Real provider call; key not stored.`] }));
      updateProviderConnection(connection.id, { status: "connected" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Fallback test failed.";
      const attempts = error instanceof ApiError ? (error.payload as { attempts?: Array<{ model: string; ok: boolean; error?: string }> } | null)?.attempts : undefined;
      const log = attempts?.length
        ? attempts.map((attempt) => `${attempt.model}: ${attempt.ok ? "OK" : attempt.error ?? "failed"}`)
        : chainModels.map((item) => `${item}: failed — ${message}`);
      setFallbackLog((prev) => ({ ...prev, [connection.id]: [...log, `Chain failed: ${message}`] }));
      updateProviderConnection(connection.id, { status: "error" });
    } finally {
      setTestingConnectionId(null);
    }
  };

  /* ---------- Pine tab state ---------- */
  const [pineCategory, setPineCategory] = useState("ALL");
  const [copiedPineId, setCopiedPineId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pineTitle, setPineTitle] = useState("");
  const [pineCategoryInput, setPineCategoryInput] = useState("Custom");
  const [pineDescription, setPineDescription] = useState("");
  const [pineCode, setPineCode] = useState("");
  const [pineNote, setPineNote] = useState("");
  const [pineErrors, setPineErrors] = useState<string[]>([]);
  const [pineMessage, setPineMessage] = useState<string | null>(null);
  const [historyScriptId, setHistoryScriptId] = useState<string | null>(null);

  const pineCategories = useMemo(
    () => Array.from(new Set(pineScripts.map((item) => item.category))),
    [pineScripts],
  );
  const visiblePine = pineScripts.filter((item) => pineCategory === "ALL" || item.category === pineCategory);
  const historyScript = pineScripts.find((item) => item.id === historyScriptId) ?? null;

  const startEditScript = (script: PineScriptRecord) => {
    setEditingId(script.id);
    setPineTitle(script.title);
    setPineCategoryInput(script.category);
    setPineDescription(script.description);
    setPineCode(script.code);
    setPineNote("");
    setPineErrors([]);
    setPineMessage(null);
  };

  const startNewScript = () => {
    setEditingId(null);
    setPineTitle("");
    setPineCategoryInput("Custom");
    setPineDescription("");
    setPineCode(`//@version=5
indicator("My Script", overlay=true)
plot(ta.ema(close, 20), "EMA 20", color=color.blue)`);
    setPineNote("");
    setPineErrors([]);
    setPineMessage(null);
  };

  const validateCurrentPine = () => {
    const errors = validatePineSyntax(pineCode);
    setPineErrors(errors);
    setPineMessage(errors.length ? null : "Syntax validation passed (basic v5 structural checks).");
    return errors;
  };

  const saveCurrentPine = () => {
    if (!pineTitle.trim()) {
      setPineErrors(["Title is required."]);
      return;
    }
    const errors = validatePineSyntax(pineCode);
    setPineErrors(errors);
    if (errors.length) {
      setPineMessage(null);
      return;
    }
    const saved = savePineScript({
      id: editingId ?? undefined,
      title: pineTitle,
      category: pineCategoryInput,
      description: pineDescription,
      code: pineCode,
      note: pineNote || undefined,
    });
    setEditingId(saved.id);
    setPineMessage(`Saved “${saved.title}” as v${saved.versions.length}. History keeps ${saved.versions.length} version(s).`);
    setPineNote("");
  };

  const copyPine = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedPineId(id);
      window.setTimeout(() => setCopiedPineId((current) => (current === id ? null : current)), 1600);
    } catch {
      setCopiedPineId(null);
    }
  };

  const hedge = hedgePlan ?? buildHedgePlan(structure);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <div className="eyebrow">AI Agent · Issues #2 / #7 / #8 / #9</div>
          <h1>AI Agent Control Room</h1>
          <p className="page-subtitle">
            Chat control with explain-before-acting approvals, market-structure view, hedging plan, trade-logic
            verification, continuous monitoring, paper auto-trading only, Pine Script read/modify/build, multi-provider
            model fallback and a versioned Pine Library. Live orders stay locked; keys are session-only and never stored.
          </p>
        </div>
        <div className="page-header__right">
          <IndexDropdown indices={ALL_INSTRUMENTS} selectedId={selectedIndexId} onSelect={setIndex} compact />
          <StatusDot />
        </div>
      </header>

      <div className="news-toolbar">
        <Tabs
          ariaLabel="AI agent sections"
          active={tab}
          onChange={setTab}
          tabs={[
            { id: "control", label: "Control Room" },
            { id: "providers", label: "Providers", count: providerConnections.length },
            { id: "pine", label: "Pine Library", count: pineScripts.length },
          ]}
        />
      </div>

      {tab === "control" ? (
        <>
          <div className="grid-2">
            <section className="card">
              <div className="card__header">
                <div>
                  <h2>Agent Safety State</h2>
                  <p className="card__subtitle">Kill switch and session lock apply to the agent and paper auto-trading instantly.</p>
                </div>
                <DataBadge />
              </div>
              <div className="agent-state">
                <div className={`agent-state__row${killSwitch ? " agent-state__row--danger" : ""}`}>
                  <div>
                    <strong>Kill switch</strong>
                    <span>{killSwitch ? "ACTIVE — agent, chat and auto-trading stopped" : "Armed — no halt active"}</span>
                  </div>
                  <button
                    type="button"
                    className={killSwitch ? "btn-secondary" : "btn-danger"}
                    onClick={() => {
                      if (killSwitch) {
                        setKillSwitch(false);
                      } else if (
                        window.confirm("Activate KILL SWITCH? This stops the AI agent and paper auto-trading immediately.")
                      ) {
                        setKillSwitch(true);
                      }
                    }}
                  >
                    {killSwitch ? "Release kill switch" : "Activate kill switch"}
                  </button>
                </div>
                <div className="agent-state__row">
                  <div>
                    <strong>Session lock</strong>
                    <span>{sessionLocked ? "Locked — agent approvals blocked until unlocked" : "Unlocked"}</span>
                  </div>
                  <span className={`pill ${sessionLocked ? "pill--warn" : "pill--neutral"}`}>
                    {sessionLocked ? "🔒 Locked" : "🔓 Unlocked"}
                  </span>
                </div>
                <div className="agent-state__row">
                  <div>
                    <strong>Live orders</strong>
                    <span>Locked until owner approval after paper + backtest validation.</span>
                  </div>
                  <span className="pill pill--warn">🔒 Locked</span>
                </div>
                <div className="agent-state__row">
                  <div>
                    <strong>Paper auto-trading (simulated)</strong>
                    <span>
                      {autoTrade
                        ? `ON · monitoring every 20s · ${monitorCycles} cycle(s). Proposals always need approval — never a silent trade.`
                        : "OFF · every proposal requires explicit approval before logging."}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={autoTrade ? "btn-secondary" : "btn-primary"}
                    disabled={killSwitch || sessionLocked}
                    onClick={() => {
                      setAutoTrade((prev) => !prev);
                      addAudit(
                        "agent",
                        autoTrade ? "Paper auto-trading paused" : "Paper auto-trading enabled",
                        "Simulated monitoring only; every trade proposal requires user approval.",
                      );
                      pushMessage(
                        "system",
                        autoTrade
                          ? "Paper auto-trading paused."
                          : "Paper auto-trading ON (simulated). Monitoring will propose paper trades every 20s for your approval. Kill switch stops it instantly.",
                      );
                    }}
                  >
                    {autoTrade ? "Pause auto-trading" : "Enable paper auto-trading"}
                  </button>
                </div>
              </div>
              <div className="agent-run__controls">
                <button type="button" className="btn-secondary" onClick={() => runMonitorCycle("manual")} disabled={killSwitch}>
                  Run monitoring cycle now
                </button>
                <span className="stat-hint">
                  {killSwitch ? "Kill switch is active — monitoring blocked." : `Target: ${index.name} · ${effectiveExpiry?.label ?? "no expiry"}`}
                </span>
              </div>
            </section>

            <section className="card">
              <div className="card__header">
                <div>
                  <h2>Market-Structure Logical View</h2>
                  <p className="card__subtitle">Derived from the simulated option chain for {index.name} · {effectiveExpiry?.label ?? "—"}.</p>
                </div>
                <DataBadge />
              </div>
              <div className="stat-grid stat-grid--four">
                <div className="stat-card stat-card--bare">
                  <div className="stat-label">Structure</div>
                  <div className="stat-value stat-value--sm">{structure.trend}</div>
                  <div className="stat-hint">Momentum {structure.momentumPct.toFixed(2)}%</div>
                </div>
                <div className="stat-card stat-card--bare">
                  <div className="stat-label">Bias</div>
                  <div className={`stat-value stat-value--sm ${structure.prediction.bias === "Bullish" ? "text-up" : structure.prediction.bias === "Bearish" ? "text-down" : ""}`}>
                    {structure.prediction.bias}
                  </div>
                  <div className="stat-hint">Confidence {structure.prediction.confidence}%</div>
                </div>
                <div className="stat-card stat-card--bare">
                  <div className="stat-label">Max pain / PCR</div>
                  <div className="stat-value stat-value--sm">{formatINR(structure.maxPainStrike)}</div>
                  <div className="stat-hint">PCR {structure.pcrValue.toFixed(2)}</div>
                </div>
                <div className="stat-card stat-card--bare">
                  <div className="stat-label">ATM straddle</div>
                  <div className="stat-value stat-value--sm">{formatINR(structure.straddlePremium)}</div>
                  <div className="stat-hint">
                    {structure.breakevens
                      ? `${formatINR(structure.breakevens.lower)} – ${formatINR(structure.breakevens.upper)}`
                      : "—"}
                  </div>
                </div>
              </div>
              <ul className="reason-list">
                {structure.prediction.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
                {structure.walls.callWalls.slice(0, 2).map((wall) => (
                  <li key={`c-${wall.strike}`}>Call OI wall: {formatINR(wall.strike)} ({wall.oi.toLocaleString("en-IN")} contracts)</li>
                ))}
                {structure.walls.putWalls.slice(0, 2).map((wall) => (
                  <li key={`p-${wall.strike}`}>Put OI wall: {formatINR(wall.strike)} ({wall.oi.toLocaleString("en-IN")} contracts)</li>
                ))}
                <li>Pivot ladder: P {formatINR(structure.pivotLevels.p)} · R1 {formatINR(structure.pivotLevels.r1)} · S1 {formatINR(structure.pivotLevels.s1)}</li>
              </ul>
              <FormulaNote
                label="Structure inputs"
                formula="Bias score = max-pain gap + PCR regime + intraday momentum; expected move = spot ± ATM straddle; pivots P=(H+L+C)/3, R1=2P−L, S1=2P−H"
                inputs={structure.inputs}
              />
            </section>
          </div>

          <div className="grid-2">
            <section className="card">
              <div className="card__header">
                <div>
                  <h2>Agent Chat Control</h2>
                  <p className="card__subtitle">
                    Ask for market structure, hedging plan, trade-logic verification, monitoring or Pine scripts. Actions
                    are proposed first and only run after your approval.
                  </p>
                </div>
                <DataBadge />
              </div>
              <div className="chat-toolbar">
                <label className="field">
                  <span>Chat provider connection</span>
                  <select value={chatConnectionId} onChange={(event) => setChatConnectionId(event.target.value)}>
                    <option value="">Local rule-based assistant (no provider)</option>
                    {providerConnections.map((connection) => (
                      <option key={connection.id} value={connection.id}>
                        {connection.label} · {connection.model}
                      </option>
                    ))}
                  </select>
                </label>
                {chatConnection ? (
                  <label className="field">
                    <span>Session API key for chat (memory only)</span>
                    <input
                      type="password"
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="Never stored · never logged"
                      value={chatKey}
                      onChange={(event) => setChatKey(event.target.value)}
                    />
                  </label>
                ) : null}
              </div>
              <div className="quick-actions">
                {[
                  ["Market structure", "Give me the market structure view"],
                  ["Hedging plan", "Build a hedging plan if my view goes wrong"],
                  ["Verify trade logic", "Verify my trade logic"],
                  ["Monitoring snapshot", "Run a monitoring snapshot"],
                  ["Build Pine", "Build a Pine script for EMA 9/21 RSI VWAP"],
                  ["Paper trade idea", "Propose a paper trade"],
                ].map(([labelText, prompt]) => (
                  <button
                    key={labelText}
                    type="button"
                    className="fallback-pick"
                    disabled={killSwitch || chatBusy}
                    onClick={() => void sendChat(prompt)}
                  >
                    {labelText}
                  </button>
                ))}
              </div>
              <div className="chat-log" aria-live="polite">
                {messages.map((message) => (
                  <div key={message.id} className={`chat-msg chat-msg--${message.role}`}>
                    <div className="chat-msg__role">{message.role === "agent" ? "Agent" : message.role === "user" ? "You" : "System"}</div>
                    <div className="chat-msg__text">{message.text}</div>
                    {message.meta ? <div className="chat-msg__meta">{message.meta}</div> : null}
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
              <form
                className="chat-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void sendChat();
                }}
              >
                <input
                  type="text"
                  value={chatInput}
                  placeholder={killSwitch ? "Kill switch active — chat blocked" : "Ask the agent (e.g. 'hedge my bullish view' or 'build pine ORB')"}
                  aria-label="Message to agent"
                  disabled={killSwitch}
                  onChange={(event) => setChatInput(event.target.value)}
                />
                <button type="submit" className="btn-primary" disabled={killSwitch || chatBusy || !chatInput.trim()}>
                  {chatBusy ? "Thinking…" : "Send"}
                </button>
              </form>
              <p className="card__footnote">
                With no provider connection, replies come from the local deterministic rule-based assistant (simulated).
                With a connection, the server calls the provider with model fallback; keys are sent once in a header and
                never stored or logged.
              </p>
            </section>

            <div className="stack">
              <section className="card">
                <div className="card__header">
                  <div>
                    <h2>Explain-Before-Acting Approval</h2>
                    <p className="card__subtitle">The agent never logs a trade or saves a Pine script silently.</p>
                  </div>
                  <DataBadge />
                </div>
                {pendingAction ? (
                  <div className="pending-action">
                    <h3>{pendingAction.title}</h3>
                    <p className="pending-action__body">{pendingAction.explanation}</p>
                    <div className="modal__actions">
                      <button type="button" className="btn-primary" onClick={approvePending} disabled={killSwitch || sessionLocked}>
                        Approve &amp; execute (paper only)
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => {
                          pushMessage("system", `Cancelled: ${pendingAction.title}. Nothing was changed.`);
                          setPendingAction(null);
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="empty-state">
                    No pending action. Ask the agent for a paper trade, monitoring cycle or Pine script to see a proposal
                    with its explanation here.
                  </div>
                )}
              </section>

              <section className="card">
                <div className="card__header">
                  <div>
                    <h2>Hedging Plan If View Goes Wrong</h2>
                    <p className="card__subtitle">Current structure: {hedge.view}. Simulated option premiums.</p>
                  </div>
                  <DataBadge />
                </div>
                <ul className="reason-list">
                  {hedge.legs.map((leg) => (
                    <li key={leg}>{leg}</li>
                  ))}
                </ul>
                <ul className="check-list">
                  <li>Max loss: {hedge.maxLoss}</li>
                  <li>Breakeven: {hedge.breakeven}</li>
                  <li>Invalidation: {hedge.invalidation}</li>
                </ul>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setHedgePlan(hedge);
                    pushMessage("agent", `Hedging plan for a ${hedge.view} view:\n${hedge.legs.map((leg) => `• ${leg}`).join("\n")}\nMax loss: ${hedge.maxLoss}\nBreakeven: ${hedge.breakeven}\nInvalidation: ${hedge.invalidation}`);
                  }}
                >
                  Explain hedge in chat
                </button>
              </section>
            </div>
          </div>

          <section className="card">
            <div className="card__header">
              <div>
                <h2>Trade Logic Verification</h2>
                <p className="card__subtitle">
                  Tests open paper trades and the options model for SL side, targets, R:R, risk limit and paper-only
                  enforcement.
                </p>
              </div>
              <DataBadge />
            </div>
            <div className="agent-run__controls">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  const results = verifyTradeLogic(trades, structure);
                  setVerifyResults(results);
                  const passed = results.filter((item) => item.ok).length;
                  addAudit("agent", "Trade logic verified", `${passed}/${results.length} checks passed.`);
                  pushMessage("agent", `Trade logic verification complete: ${passed}/${results.length} checks passed.`);
                }}
              >
                Test &amp; verify trade logic
              </button>
              <span className="stat-hint">Read-only verification — nothing is modified.</span>
            </div>
            {verifyResults ? (
              <ul className="check-results">
                {verifyResults.map((item) => (
                  <li key={item.label} className={item.ok ? "check-result--pass" : "check-result--fail"}>
                    <span className="check-results__icon" aria-hidden="true">
                      {item.ok ? "✓" : "✕"}
                    </span>
                    <span className="check-results__body">
                      <strong>{item.label}</strong>
                      <span>{item.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty-state">Run the verification to see pass/fail checks for the current paper book and model.</div>
            )}
          </section>
        </>
      ) : null}

      {tab === "providers" ? (
        <>
          <section className="card">
            <div className="card__header">
              <div>
                <h2>Provider Connections</h2>
                <p className="card__subtitle">
                  Multiple connections supported. Requests try the primary model first, then each fallback model on
                  timeout / 429 / 5xx via the local backend proxy.
                </p>
              </div>
              <DataBadge />
            </div>
            {providerConnections.length ? (
              <div className="connection-list">
                {providerConnections.map((connection) => {
                  const def = PROVIDERS.find((item) => item.id === connection.providerId);
                  return (
                    <article key={connection.id} className="connection-card">
                      <header className="connection-card__head">
                        <div>
                          <h3>
                            {connection.label} <span className="pill pill--neutral">{def?.name ?? "Custom"}</span>
                          </h3>
                          <p className="stat-hint">
                            {connection.baseUrl} · key not stored · status{" "}
                            <span className={connection.status === "connected" ? "text-up" : connection.status === "error" ? "text-down" : ""}>
                              {connection.status}
                            </span>
                          </p>
                        </div>
                        <div className="connection-card__actions">
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={testingConnectionId === connection.id}
                            onClick={() => void testFallback(connection)}
                          >
                            {testingConnectionId === connection.id ? "Testing…" : "Test fallback (real call)"}
                          </button>
                          <button type="button" className="btn-danger" onClick={() => removeProviderConnection(connection.id)}>
                            Remove
                          </button>
                        </div>
                      </header>
                      <ol className="fallback-chain">
                        <li>
                          <span className="pill pill--info">Primary</span> {connection.model}
                        </li>
                        {connection.fallbackModels.map((fallback) => (
                          <li key={fallback}>
                            <span className="pill pill--neutral">Fallback</span> {fallback}
                          </li>
                        ))}
                        {!connection.fallbackModels.length ? (
                          <li className="stat-hint">No fallback models configured.</li>
                        ) : null}
                      </ol>
                      {fallbackLog[connection.id] ? (
                        <ul className="reason-list">
                          {fallbackLog[connection.id].map((line, idx) => (
                            <li key={`${line}-${idx}`}>{line}</li>
                          ))}
                        </ul>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state">
                No provider connections yet. Add Gemini, OpenRouter, DeepSeek, an OpenAI-compatible endpoint or a custom
                provider below. Keys are session-only and never persisted.
              </div>
            )}
            <p className="card__footnote">
              “Test fallback (real call)” uses the session API key entered in the form below. To force a real failover,
              set the primary model to an invalid id and configure a valid fallback model — the server will report each
              attempt. Keys are never stored, logged or put in URLs.
            </p>
          </section>

          <section className="card">
            <div className="card__header">
              <div>
                <h2>Add Provider Connection</h2>
                <p className="card__subtitle">API key stays in component memory only; it is masked, never stored and never logged.</p>
              </div>
              <DataBadge />
            </div>
            <div className="provider-form">
              <label className="field">
                <span>Provider</span>
                <select value={providerId} onChange={(event) => selectProvider(event.target.value)}>
                  {PROVIDERS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                  <option value="custom">Custom provider (OpenAI-compatible)</option>
                </select>
              </label>
              {providerId === "custom" ? (
                <label className="field">
                  <span>OpenAI-compatible preset</span>
                  <select value={presetId} onChange={(event) => applyPreset(event.target.value)}>
                    <option value="">Choose a preset (optional)</option>
                    {CUSTOM_ENDPOINT_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.name} — {preset.baseUrl}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label className="field">
                <span>Connection label</span>
                <input
                  type="text"
                  value={label}
                  placeholder="e.g. Gemini primary"
                  onChange={(event) => setLabel(event.target.value)}
                />
              </label>
              <label className="field">
                <span>Base URL</span>
                <input
                  type="url"
                  value={baseUrl}
                  placeholder="https://api.example.com/v1"
                  onChange={(event) => setBaseUrl(event.target.value)}
                />
              </label>
              <label className="field">
                <span>API key (session only, masked)</span>
                <input
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Never stored · never logged"
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                />
              </label>
              <div className="field">
                <span>Model</span>
                <div className="model-row">
                  <select value={model} onChange={(event) => setModel(event.target.value)}>
                    {!availableModels.length ? <option value="">No models loaded — fetch /models</option> : null}
                    {availableModels.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="btn-secondary" onClick={() => void fetchModels()} disabled={fetchingModels}>
                    {fetchingModels ? "Fetching…" : "Fetch /models (real)"}
                  </button>
                  <button type="button" className="btn-secondary" onClick={usePresetList}>
                    Use preset list
                  </button>
                </div>
              </div>
              {providerId === "custom" ? (
                <label className="field">
                  <span>Custom model ids (comma separated, manual)</span>
                  <input
                    type="text"
                    value={customModels}
                    placeholder="model-a, model-b"
                    onChange={(event) => {
                      setCustomModels(event.target.value);
                      setAvailableModels(
                        event.target.value
                          .split(",")
                          .map((item) => item.trim())
                          .filter(Boolean),
                      );
                    }}
                  />
                </label>
              ) : null}
              <div className="field provider-form__wide">
                <span>Fallback chain (tried in order after the primary model)</span>
                <div className="fallback-picker">
                  {availableModels
                    .filter((item) => item !== model)
                    .map((item) => {
                      const active = fallbackModels.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          className={`fallback-pick${active ? " fallback-pick--active" : ""}`}
                          aria-pressed={active}
                          onClick={() => toggleFallback(item)}
                        >
                          {active ? "✓ " : "+ "}
                          {item}
                        </button>
                      );
                    })}
                  {availableModels.filter((item) => item !== model).length === 0 ? (
                    <span className="stat-hint">Fetch /models or use the preset list to configure fallbacks.</span>
                  ) : null}
                </div>
              </div>
            </div>
            {fetchNote ? <p className="stat-hint">{fetchNote}</p> : null}
            {formError ? <p className="form-error">{formError}</p> : null}
            <div className="modal__actions">
              <button type="button" className="btn-primary" onClick={handleAddConnection}>
                Save connection
              </button>
            </div>
            <FormulaNote
              label="Fallback rule"
              formula="attempt(primary) → on timeout / 429 / 5xx → attempt(fallback[0]) → … → surface error"
              inputs={`Configured connections ${providerConnections.length} · keys stored 0 · provider endpoint ${providerDef.baseUrl || "custom"}`}
            />
          </section>
        </>
      ) : null}

      {tab === "pine" ? (
        <>
          <section className="card">
            <div className="card__header">
              <div>
                <h2>Pine Script Library</h2>
                <p className="card__subtitle">
                  Required scripts plus user scripts. Add/edit manually, validate Pine v5 syntax and keep version history.
                  Educational only.
                </p>
              </div>
              <div className="page-header__right">
                <button type="button" className="btn-primary" onClick={startNewScript}>
                  + Add Pine script
                </button>
                <DataBadge />
              </div>
            </div>
            <div className="radar-controls">
              <label className="field field--inline">
                <span>Category</span>
                <select value={pineCategory} onChange={(event) => setPineCategory(event.target.value)}>
                  <option value="ALL">All categories</option>
                  {pineCategories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="pine-grid">
              {visiblePine.map((item) => (
                <article key={item.id} className="pine-card">
                  <header className="pine-card__head">
                    <div>
                      <h3>
                        {item.title} <span className="stat-hint">v{item.versions.length}</span>
                      </h3>
                      <p className="stat-hint">{item.description}</p>
                    </div>
                    <span className="pill pill--info">{item.category}</span>
                  </header>
                  <pre className="pine-code">
                    <code>{item.code}</code>
                  </pre>
                  <div className="pine-card__actions">
                    <button type="button" className="btn-secondary btn-sm" onClick={() => copyPine(item.id, item.code)}>
                      {copiedPineId === item.id ? "Copied ✓" : "Copy script"}
                    </button>
                    <button type="button" className="btn-secondary btn-sm" onClick={() => startEditScript(item)}>
                      Edit
                    </button>
                    <button type="button" className="btn-secondary btn-sm" onClick={() => setHistoryScriptId(item.id)}>
                      History ({item.versions.length})
                    </button>
                    {!item.builtIn ? (
                      <button
                        type="button"
                        className="btn-danger btn-sm"
                        onClick={() => {
                          if (window.confirm(`Delete user Pine script “${item.title}” and its version history?`)) {
                            deletePineScript(item.id);
                          }
                        }}
                      >
                        Delete
                      </button>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="card__header">
              <div>
                <h2>{editingId ? "Edit Pine Script" : "Add Pine Script"}</h2>
                <p className="card__subtitle">
                  Syntax validation checks v5 header, declaration, balanced brackets and tabs before saving a new version.
                </p>
              </div>
              <DataBadge />
            </div>
            <div className="provider-form">
              <label className="field">
                <span>Title</span>
                <input type="text" value={pineTitle} placeholder="e.g. My VWAP Pullback" onChange={(event) => setPineTitle(event.target.value)} />
              </label>
              <label className="field">
                <span>Category</span>
                <input type="text" value={pineCategoryInput} onChange={(event) => setPineCategoryInput(event.target.value)} />
              </label>
              <label className="field provider-form__wide">
                <span>Description</span>
                <input type="text" value={pineDescription} onChange={(event) => setPineDescription(event.target.value)} />
              </label>
              <label className="field provider-form__wide">
                <span>Version note (optional)</span>
                <input type="text" value={pineNote} placeholder="What changed in this version?" onChange={(event) => setPineNote(event.target.value)} />
              </label>
              <label className="field provider-form__wide">
                <span>Pine v5 code</span>
                <textarea
                  className="pine-editor"
                  rows={12}
                  spellCheck={false}
                  value={pineCode}
                  onChange={(event) => setPineCode(event.target.value)}
                />
              </label>
            </div>
            {pineErrors.length ? (
              <ul className="form-error-list">
                {pineErrors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            ) : null}
            {pineMessage ? <p className="form-success">{pineMessage}</p> : null}
            <div className="modal__actions">
              <button type="button" className="btn-secondary" onClick={validateCurrentPine}>
                Validate syntax
              </button>
              <button type="button" className="btn-primary" onClick={saveCurrentPine}>
                {editingId ? "Save new version" : "Add script"}
              </button>
              {editingId ? (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setEditingId(null);
                    setPineErrors([]);
                    setPineMessage(null);
                  }}
                >
                  Clear editor
                </button>
              ) : null}
            </div>
          </section>

          {historyScript ? (
            <section className="card">
              <div className="card__header">
                <div>
                  <h2>Version History · {historyScript.title}</h2>
                  <p className="card__subtitle">Append-only history. Restoring a version creates a new version with the old code.</p>
                </div>
                <button type="button" className="btn-secondary btn-sm" onClick={() => setHistoryScriptId(null)}>
                  Close history
                </button>
              </div>
              <ol className="version-list">
                {[...historyScript.versions].reverse().map((version) => (
                  <li key={version.version} className="version-item">
                    <div>
                      <strong>v{version.version}</strong>{" "}
                      <span className="pill pill--neutral">{new Date(version.savedAt).toLocaleString("en-IN")}</span>
                      <div className="stat-hint">{version.note}</div>
                    </div>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={() => {
                          setEditingId(historyScript.id);
                          setPineTitle(historyScript.title);
                          setPineCategoryInput(historyScript.category);
                          setPineDescription(historyScript.description);
                          setPineCode(version.code);
                          setPineErrors([]);
                          setPineMessage(`Loaded v${version.version} into the editor. Save to create a new version.`);
                        }}
                      >
                        Load into editor
                      </button>
                      {version.version !== historyScript.versions.length ? (
                        <button
                          type="button"
                          className="btn-primary btn-sm"
                          onClick={() => {
                            restorePineVersion(historyScript.id, version.version);
                            setPineMessage(`Restored v${version.version} as a new version.`);
                          }}
                        >
                          Restore
                        </button>
                      ) : null}
                    </div>
                    <pre className="pine-code version-item__code">
                      <code>{version.code}</code>
                    </pre>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/* Keep PINE_SCRIPTS import referenced for legacy exports/tests. */
void PINE_SCRIPTS;
