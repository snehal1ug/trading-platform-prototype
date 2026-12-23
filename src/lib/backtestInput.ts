/**
 * Validation for the Real Data Vault backtest form.
 *
 * The HTML inputs are plain text/number fields, so blank or out-of-range values
 * must be caught here before a request is sent. Returning field-keyed errors
 * lets the page highlight the exact input instead of showing an opaque API 400.
 */

export const REAL_BACKTEST_INSTRUMENTS = ["NIFTY", "BANKNIFTY", "Full F&O"] as const;
export type RealBacktestInstrument = (typeof REAL_BACKTEST_INSTRUMENTS)[number];

export const REAL_BACKTEST_STRATEGY_IDS = [
  "all",
  "max-pain-pin",
  "straddle-pressure-short",
  "orb-15m",
  "vwap-reversion",
  "pivot-bounce",
] as const;

export const MIN_START_EQUITY = 10_000;
export const MAX_BROKERAGE_PER_TRADE = 10_000;
export const MAX_SLIPPAGE_BPS = 500;

export interface RealBacktestRawInput {
  instrument: string;
  strategyId: string;
  years: string;
  startEquity: string;
  brokeragePerTrade: string;
  slippageBps: string;
}

export interface RealBacktestInputValues {
  instrument: RealBacktestInstrument;
  strategyId: string;
  years: number;
  startEquity: number;
  brokeragePerTrade: number;
  slippageBps: number;
}

export type RealBacktestField = keyof RealBacktestRawInput;
export type RealBacktestFieldErrors = Partial<Record<RealBacktestField, string>>;

export interface RealBacktestValidationResult {
  values: RealBacktestInputValues | null;
  errors: RealBacktestFieldErrors;
}

function parseNumeric(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function validateRealBacktestInput(raw: RealBacktestRawInput): RealBacktestValidationResult {
  const errors: RealBacktestFieldErrors = {};

  const instrument = REAL_BACKTEST_INSTRUMENTS.includes(raw.instrument as RealBacktestInstrument)
    ? (raw.instrument as RealBacktestInstrument)
    : null;
  if (!instrument) {
    errors.instrument = "Choose a supported instrument (NIFTY, BANKNIFTY or Full F&O).";
  }

  const strategyId = REAL_BACKTEST_STRATEGY_IDS.includes(
    raw.strategyId as (typeof REAL_BACKTEST_STRATEGY_IDS)[number],
  )
    ? raw.strategyId
    : null;
  if (!strategyId) {
    errors.strategyId = "Choose a supported backtest strategy.";
  }

  const years = parseNumeric(raw.years);
  if (!raw.years.trim()) {
    errors.years = "Enter a backtest window in years (1–10).";
  } else if (years === null) {
    errors.years = "Window must be a number between 1 and 10 years.";
  } else if (!Number.isInteger(years)) {
    errors.years = "Window must be a whole number of years (1–10).";
  } else if (years < 1 || years > 10) {
    errors.years = "Window must be between 1 and 10 years.";
  }

  const startEquity = parseNumeric(raw.startEquity);
  if (!raw.startEquity.trim()) {
    errors.startEquity = "Enter starting capital (minimum ₹10,000).";
  } else if (startEquity === null) {
    errors.startEquity = "Starting capital must be a valid number.";
  } else if (startEquity < MIN_START_EQUITY) {
    errors.startEquity = "Starting capital must be at least ₹10,000.";
  }

  const brokeragePerTrade = parseNumeric(raw.brokeragePerTrade);
  if (!raw.brokeragePerTrade.trim()) {
    errors.brokeragePerTrade = "Enter brokerage per trade (0 or more).";
  } else if (brokeragePerTrade === null) {
    errors.brokeragePerTrade = "Brokerage per trade must be a valid number.";
  } else if (brokeragePerTrade < 0 || brokeragePerTrade > MAX_BROKERAGE_PER_TRADE) {
    errors.brokeragePerTrade = "Brokerage per trade must be between ₹0 and ₹10,000.";
  }

  const slippageBps = parseNumeric(raw.slippageBps);
  if (!raw.slippageBps.trim()) {
    errors.slippageBps = "Enter slippage in bps (0–500).";
  } else if (slippageBps === null) {
    errors.slippageBps = "Slippage must be a valid number.";
  } else if (slippageBps < 0 || slippageBps > MAX_SLIPPAGE_BPS) {
    errors.slippageBps = "Slippage must be between 0 and 500 bps.";
  }

  if (
    Object.keys(errors).length > 0 ||
    instrument === null ||
    strategyId === null ||
    years === null ||
    startEquity === null ||
    brokeragePerTrade === null ||
    slippageBps === null
  ) {
    return { values: null, errors };
  }

  return {
    values: {
      instrument,
      strategyId,
      years,
      startEquity,
      brokeragePerTrade,
      slippageBps,
    },
    errors,
  };
}
