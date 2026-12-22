import type { GlobalIndex, MoneyFlowRow, NewsItem } from "../types/market";

export const GLOBAL_INDICES: GlobalIndex[] = [
  { id: "SPX", name: "S&P 500", region: "US", value: 6482.5, changePct: 0.42 },
  { id: "NDX", name: "Nasdaq Composite", region: "US", value: 21840.3, changePct: 0.78 },
  { id: "DJI", name: "Dow Jones", region: "US", value: 46210.9, changePct: 0.18 },
  { id: "FTSE", name: "FTSE 100", region: "UK", value: 8642.1, changePct: -0.21 },
  { id: "DAX", name: "DAX", region: "Germany", value: 24180.6, changePct: -0.34 },
  { id: "CAC", name: "CAC 40", region: "France", value: 8120.4, changePct: -0.12 },
  { id: "N225", name: "Nikkei 225", region: "Japan", value: 40210.8, changePct: 1.05 },
  { id: "HSI", name: "Hang Seng", region: "Hong Kong", value: 23150.2, changePct: -0.64 },
  { id: "KOSPI", name: "KOSPI", region: "South Korea", value: 2890.7, changePct: 0.31 },
  { id: "ASX", name: "ASX 200", region: "Australia", value: 8420.9, changePct: 0.24 },
  { id: "SGX", name: "SGX Nifty", region: "Singapore", value: 26512.0, changePct: 0.38 },
  { id: "SSE", name: "Shanghai Composite", region: "China", value: 3320.6, changePct: -0.45 },
  { id: "SX5E", name: "Euro Stoxx 50", region: "Europe", value: 5240.3, changePct: -0.28 },
  { id: "VIX", name: "India VIX", region: "India", value: 13.42, changePct: -2.15 },
];

export const MONEY_FLOW: MoneyFlowRow[] = [
  { label: "FII / FPI", category: "FII", cash: -1842.5, futures: 620.4, options: 2140.8 },
  { label: "DII", category: "DII", cash: 1520.2, futures: -180.6, options: 410.3 },
  { label: "Pro desk", category: "Pro", cash: 320.8, futures: 940.2, options: -1650.5 },
  { label: "Retail", category: "Retail", cash: 210.4, futures: -140.7, options: -890.6 },
];

export const NEWS_ITEMS: NewsItem[] = [
  {
    id: "n1",
    title: "RBI holds repo rate, signals inflation glide path remains on track",
    source: "Simulated wire",
    region: "India",
    impact: "High",
    time: "09:42 IST",
    summary: "Policy stance neutral; rate-sensitive banks and realty likely to react. Simulated headline for prototype.",
  },
  {
    id: "n2",
    title: "US CPI print cools slightly; Fed futures price higher odds of a pause",
    source: "Simulated global desk",
    region: "Global",
    impact: "High",
    time: "08:15 IST",
    summary: "Dollar index softens, emerging market flows positive. Simulated headline for prototype.",
  },
  {
    id: "n3",
    title: "Crude oil slips below $72/bbl on demand concerns",
    source: "Simulated commodity desk",
    region: "Global",
    impact: "Medium",
    time: "07:50 IST",
    summary: "Favourable for oil importers, paints and aviation; negative for upstream producers. Simulated.",
  },
  {
    id: "n4",
    title: "FIIs turn net sellers in cash market; DIIs absorb supply",
    source: "Simulated flows desk",
    region: "India",
    impact: "Medium",
    time: "08:05 IST",
    summary: "Flows remain mixed; index futures open interest rises into expiry week. Simulated.",
  },
  {
    id: "n5",
    title: "IT majors slip on cautious deal pipeline commentary from US peers",
    source: "Simulated tech desk",
    region: "Global",
    impact: "Medium",
    time: "07:20 IST",
    summary: "Watch NIFTY IT and large-cap IT options OI for short buildup. Simulated.",
  },
  {
    id: "n6",
    title: "SEBI tightens index derivatives position limits from next expiry",
    source: "Simulated regulatory desk",
    region: "India",
    impact: "High",
    time: "Yesterday 18:30 IST",
    summary: "Could lower index option turnover; monitor expiry-day straddle premiums. Simulated.",
  },
  {
    id: "n7",
    title: "Bank credit growth steady at 11.8% YoY; NIMs stable",
    source: "Simulated banking desk",
    region: "India",
    impact: "Low",
    time: "Yesterday 17:10 IST",
    summary: "Neutral for PSU banks; private banks see modest NIM pressure. Simulated.",
  },
  {
    id: "n8",
    title: "China stimulus hopes lift metals; copper and aluminium gain",
    source: "Simulated metals desk",
    region: "Global",
    impact: "Medium",
    time: "06:45 IST",
    summary: "Positive for metal producers; watch Hindalco, Vedanta and SAIL OI buildup. Simulated.",
  },
  {
    id: "n9",
    title: "Monsoon deficit narrows; food inflation risks ease",
    source: "Simulated macro desk",
    region: "India",
    impact: "Low",
    time: "Yesterday 16:20 IST",
    summary: "FMCG and agri-input names may see relief; keep position sizes normal. Simulated.",
  },
  {
    id: "n10",
    title: "Japan equities lead Asia higher as yen weakens past 150",
    source: "Simulated Asia desk",
    region: "Global",
    impact: "Low",
    time: "07:05 IST",
    summary: "Risk-on tone supports IT exporters and auto ancillary sentiment. Simulated.",
  },
  {
    id: "n11",
    title: "Expiry week: NIFTY max pain near 26,500; call writers dominate 26,600",
    source: "Simulated options desk",
    region: "India",
    impact: "High",
    time: "09:30 IST",
    summary: "OI walls suggest range-bound expiry; watch 26,450 support and 26,600 resistance. Simulated.",
  },
  {
    id: "n12",
    title: "Gold near record high as central banks keep buying",
    source: "Simulated commodity desk",
    region: "Global",
    impact: "Low",
    time: "Yesterday 15:40 IST",
    summary: "Supports gold finance NBFCs; no direct F&O impact for most names. Simulated.",
  },
];

export interface BrokerDefinition {
  id: string;
  name: string;
  tagline: string;
  color: string;
  oauthOnly: true;
}

export const BROKERS: BrokerDefinition[] = [
  { id: "zerodha", name: "Zerodha", tagline: "Kite Connect OAuth · read-only analytics", color: "#f97316", oauthOnly: true },
  { id: "kotak", name: "Kotak", tagline: "Kotak Neo API OAuth · read-only", color: "#ef4444", oauthOnly: true },
  { id: "fyers", name: "Fyers", tagline: "Fyers API v3 OAuth · read-only", color: "#3b82f6", oauthOnly: true },
  { id: "upstox", name: "Upstox", tagline: "Upstox OAuth · primary read-only data", color: "#8b5cf6", oauthOnly: true },
  { id: "mstock", name: "mStock", tagline: "mStock API OAuth · read-only", color: "#14b8a6", oauthOnly: true },
  { id: "dhan", name: "Dhan", tagline: "Dhan API OAuth · backup read-only", color: "#22c55e", oauthOnly: true },
  { id: "groww", name: "Groww", tagline: "Groww API OAuth · read-only", color: "#0ea5e9", oauthOnly: true },
];

export interface ProviderDefinition {
  id: string;
  name: string;
  baseUrl: string;
  defaultModel: string;
  models: string[];
  note: string;
}

export const PROVIDERS: ProviderDefinition[] = [
  {
    id: "gemini",
    name: "Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-2.5-flash",
    models: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash", "gemini-2.0-flash-lite"],
    note: "OpenAI-compatible endpoint · API key stays in memory only",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "deepseek/deepseek-chat",
    models: ["deepseek/deepseek-chat", "anthropic/claude-3.5-sonnet", "google/gemini-2.5-flash", "openai/gpt-4o-mini"],
    note: "Model router · fallback chain supported",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    models: ["deepseek-chat", "deepseek-reasoner"],
    note: "OpenAI-compatible · API key stays in memory only",
  },
  {
    id: "openai-compatible",
    name: "OpenAI-compatible",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    models: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"],
    note: "Pick a preset base URL or use a custom provider below",
  },
];

export interface CustomEndpointPreset {
  id: string;
  name: string;
  baseUrl: string;
  models: string[];
}

export const CUSTOM_ENDPOINT_PRESETS: CustomEndpointPreset[] = [
  { id: "openai", name: "OpenAI", baseUrl: "https://api.openai.com/v1", models: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"] },
  { id: "groq", name: "Groq", baseUrl: "https://api.groq.com/openai/v1", models: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"] },
  { id: "together", name: "Together AI", baseUrl: "https://api.together.xyz/v1", models: ["meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo"] },
  { id: "mistral", name: "Mistral", baseUrl: "https://api.mistral.ai/v1", models: ["mistral-large-latest", "mistral-small-latest"] },
  { id: "ollama", name: "Ollama (local)", baseUrl: "http://localhost:11434/v1", models: ["llama3.1", "qwen2.5"] },
];

export interface PineScriptItem {
  id: string;
  title: string;
  category: string;
  description: string;
  code: string;
}

export const PINE_SCRIPTS: PineScriptItem[] = [
  {
    id: "max-pain-pin",
    title: "Max Pain Pin",
    category: "Expiry",
    description: "Marks the expiry-day max pain level and highlights pinning zones around it.",
    code: `//@version=5
indicator("Max Pain Pin", overlay=true)
maxPain = input.float(26500, "Max Pain strike")
pinBand = input.float(0.15, "Pin band %") / 100
upper = maxPain * (1 + pinBand)
lower = maxPain * (1 - pinBand)
plot(maxPain, "Max Pain", color=color.new(color.orange, 0), linewidth=2)
plot(upper, "Pin upper", color=color.new(color.gray, 40), style=plot.style_circles)
plot(lower, "Pin lower", color=color.new(color.gray, 40), style=plot.style_circles)`,
  },
  {
    id: "oi-buildup",
    title: "OI Buildup Matrix",
    category: "Options",
    description: "Classifies price + OI change into long/short buildup and covering signals.",
    code: `//@version=5
indicator("OI Buildup Matrix", overlay=false)
priceChg = (close - close[1]) / close[1] * 100
oiChg = input.float(0, "OI change %") // replace with feed
longBuildup = priceChg > 0.05 and oiChg > 0.5
shortBuildup = priceChg < -0.05 and oiChg > 0.5
plot(longBuildup ? 1 : shortBuildup ? -1 : 0, "Buildup", style=plot.style_columns)`,
  },
  {
    id: "orb-breakout",
    title: "Opening Range Breakout",
    category: "Intraday",
    description: "Tracks the first 15-minute range and plots breakout levels with a stop-loss guide.",
    code: `//@version=5
strategy("ORB 15m", overlay=true, initial_capital=100000)
orbHigh = ta.highest(high, 3)[1]
orbLow = ta.lowest(low, 3)[1]
plot(orbHigh, "ORB High", color=color.green)
plot(orbLow, "ORB Low", color=color.red)
longCondition = ta.crossover(close, orbHigh)
if longCondition
    strategy.entry("Long", strategy.long)
    strategy.exit("SL", from_entry="Long", stop=orbLow)`,
  },
  {
    id: "pivot-bounce",
    title: "Pivot Bounce",
    category: "Price Action",
    description: "Plots classic floor pivots and marks rejection candles at S1/R1.",
    code: `//@version=5
indicator("Pivot Bounce", overlay=true)
p = (high[1] + low[1] + close[1]) / 3
r1 = 2 * p - low[1]
s1 = 2 * p - high[1]
plot(p, "Pivot", color=color.yellow)
plot(r1, "R1", color=color.red)
plot(s1, "S1", color=color.green)`,
  },
  {
    id: "vwap-reversion",
    title: "VWAP Reversion",
    category: "Intraday",
    description: "Fades stretched moves away from VWAP with a volatility-scaled stop.",
    code: `//@version=5
strategy("VWAP Reversion", overlay=true)
vwapValue = ta.vwap(hlc3)
atrValue = ta.atr(14)
stretched = math.abs(close - vwapValue) > atrValue * 1.5
plot(vwapValue, "VWAP", color=color.blue)
bgcolor(stretched ? color.new(color.yellow, 85) : na)`,
  },
  {
    id: "ema-rsi-vwap",
    title: "EMA 9/21 + RSI + VWAP",
    category: "Trend",
    description: "EMA 9/21 crossover with RSI filter and VWAP trend confirmation. Required library script.",
    code: `//@version=5
indicator("EMA 9/21 + RSI + VWAP", overlay=true)
ema9 = ta.ema(close, 9)
ema21 = ta.ema(close, 21)
rsi14 = ta.rsi(close, 14)
vwapValue = ta.vwap(hlc3)
plot(ema9, "EMA 9", color=color.new(color.aqua, 0))
plot(ema21, "EMA 21", color=color.new(color.orange, 0))
plot(vwapValue, "VWAP", color=color.new(color.yellow, 0), linewidth=2)
longSignal = ta.crossover(ema9, ema21) and rsi14 > 52 and close > vwapValue
shortSignal = ta.crossunder(ema9, ema21) and rsi14 < 48 and close < vwapValue
plotshape(longSignal, "Long", shape.triangleup, location.belowbar, color.green, size=size.small)
plotshape(shortSignal, "Short", shape.triangledown, location.abovebar, color.red, size=size.small)`,
  },
  {
    id: "supertrend-atr",
    title: "Supertrend + ATR",
    category: "Trend",
    description: "Supertrend trailing stop with ATR-based position risk guide. Required library script.",
    code: `//@version=5
indicator("Supertrend + ATR", overlay=true)
atrPeriod = input.int(10, "ATR period")
factor = input.float(3.0, "ATR factor")
[supertrend, direction] = ta.supertrend(factor, atrPeriod)
atrValue = ta.atr(atrPeriod)
plot(supertrend, "Supertrend", color=direction < 0 ? color.green : color.red, linewidth=2)
plot(close - atrValue * 1.5, "Long stop guide", color=color.new(color.green, 50))
plot(close + atrValue * 1.5, "Short stop guide", color=color.new(color.red, 50))`,
  },
  {
    id: "rsi-divergence",
    title: "RSI Divergence",
    category: "Momentum",
    description: "Detects bullish and bearish RSI divergences against price pivots. Required library script.",
    code: `//@version=5
indicator("RSI Divergence", overlay=false)
rsi14 = ta.rsi(close, 14)
pl = ta.pivotlow(close, 5, 5)
ph = ta.pivothigh(close, 5, 5)
bullDiv = not na(pl) and rsi14 > ta.valuewhen(not na(pl), rsi14, 1)
bearDiv = not na(ph) and rsi14 < ta.valuewhen(not na(ph), rsi14, 1)
plot(rsi14, "RSI 14", color=color.new(color.blue, 0))
hline(70, "Overbought", color=color.new(color.red, 50))
hline(30, "Oversold", color=color.new(color.green, 50))
bgcolor(bullDiv ? color.new(color.green, 85) : bearDiv ? color.new(color.red, 85) : na)`,
  },
  {
    id: "position-size-calculator",
    title: "Position Size Calculator",
    category: "Risk",
    description: "Calculates quantity from capital, risk % and stop-loss distance, and shows R:R. Required library script.",
    code: `//@version=5
indicator("Position Size Calculator", overlay=false)
capital = input.float(100000, "Capital")
riskPct = input.float(1.0, "Risk % per trade")
entry = input.float(close, "Entry")
stopLoss = input.float(close * 0.98, "Stop loss")
target = input.float(close * 1.04, "Target")
riskPerUnit = math.abs(entry - stopLoss)
qty = riskPerUnit > 0 ? math.floor(capital * riskPct / 100 / riskPerUnit) : 0
rewardPerUnit = math.abs(target - entry)
rr = riskPerUnit > 0 ? rewardPerUnit / riskPerUnit : 0
plot(qty, "Qty", color=color.blue)
plot(rr, "R:R", color=color.orange)`,
  },
  {
    id: "straddle-pressure",
    title: "Straddle Pressure",
    category: "Options",
    description: "Compares ATM call and put OI to show writer pressure at the money.",
    code: `//@version=5
indicator("Straddle Pressure", overlay=false)
callOI = input.float(0, "ATM Call OI")
putOI = input.float(0, "ATM Put OI")
pcr = callOI > 0 ? putOI / callOI : 0
plot(pcr, "PCR", color=color.purple)
hline(1.0, "Neutral", color=color.gray)`,
  },
];

export const DISCLAIMER =
  "Prototype / paper trading only. Simulated data until a live broker feed is connected. Backtests are model-simulated until the NSE bhavcopy Data Vault is loaded. Not financial advice.";
