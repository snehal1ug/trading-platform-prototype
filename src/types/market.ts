/**
 * Instrument id used by the Expiry Day / Radar desks.
 * Built-in indices: NIFTY, BANKNIFTY, FINNIFTY, MIDCPNIFTY, SENSEX, BANKEX.
 * F&O stock symbols (e.g. RELIANCE, TCS) are also valid ids for expiry desks.
 */
export type IndexId = string;

export interface MarketIndex {
  id: IndexId;
  name: string;
  shortName: string;
  exchange: "NSE" | "BSE";
  lotSize: number;
  strikeStep: number;
  spot: number;
  previousClose: number;
  /** 0 = Sunday ... 6 = Saturday */
  expiryWeekday: number;
}

export interface ExpiryOption {
  /** ISO date, YYYY-MM-DD */
  date: string;
  label: string;
  /** Days to expiry from today (0 = expiry day) */
  dte: number;
  isMonthly: boolean;
}

export interface GlobalIndex {
  id: string;
  name: string;
  region: string;
  value: number;
  changePct: number;
}

export interface FnoStock {
  symbol: string;
  name: string;
  sector: string;
  ltp: number;
  previousClose: number;
  changePct: number;
  volume: number;
  oiChangePct: number;
  pcr: number;
  callWall: number;
  putWall: number;
}

export type NewsImpact = "High" | "Medium" | "Low";
export type NewsRegion = "Global" | "India";

export interface NewsItem {
  id: string;
  title: string;
  source: string;
  region: NewsRegion;
  impact: NewsImpact;
  time: string;
  summary: string;
}

export interface MoneyFlowRow {
  label: string;
  category: "FII" | "DII" | "Pro" | "Retail";
  cash: number;
  futures: number;
  options: number;
}
