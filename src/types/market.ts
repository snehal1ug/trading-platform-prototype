export type IndexId = "NIFTY" | "BANKNIFTY" | "FINNIFTY" | "MIDCPNIFTY";

export interface MarketIndex {
  id: IndexId;
  name: string;
  shortName: string;
  exchange: "NSE";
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
