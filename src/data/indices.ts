import type { ExpiryOption, IndexId, MarketIndex } from "../types/market";

/**
 * Simulated index quotes for the prototype. Replace with the live
 * Upstox/Dhan connector (read-only) when the data layer is wired.
 */
export const INDICES: MarketIndex[] = [
  {
    id: "NIFTY",
    name: "NIFTY 50",
    shortName: "NIFTY",
    exchange: "NSE",
    lotSize: 75,
    strikeStep: 50,
    spot: 26480.35,
    previousClose: 26372.1,
    expiryWeekday: 2,
  },
  {
    id: "BANKNIFTY",
    name: "BANK NIFTY",
    shortName: "BANKNIFTY",
    exchange: "NSE",
    lotSize: 35,
    strikeStep: 100,
    spot: 59120.8,
    previousClose: 59310.45,
    expiryWeekday: 2,
  },
  {
    id: "FINNIFTY",
    name: "FINNIFTY",
    shortName: "FINNIFTY",
    exchange: "NSE",
    lotSize: 65,
    strikeStep: 50,
    spot: 28340.1,
    previousClose: 28215.7,
    expiryWeekday: 2,
  },
  {
    id: "MIDCPNIFTY",
    name: "MIDCAP NIFTY",
    shortName: "MIDCPNIFTY",
    exchange: "NSE",
    lotSize: 120,
    strikeStep: 25,
    spot: 13860.55,
    previousClose: 13922.3,
    expiryWeekday: 2,
  },
  {
    id: "SENSEX",
    name: "SENSEX",
    shortName: "SENSEX",
    exchange: "BSE",
    lotSize: 20,
    strikeStep: 100,
    spot: 86750.4,
    previousClose: 86420.15,
    expiryWeekday: 5,
  },
  {
    id: "BANKEX",
    name: "BANKEX",
    shortName: "BANKEX",
    exchange: "BSE",
    lotSize: 30,
    strikeStep: 100,
    spot: 63810.25,
    previousClose: 64035.6,
    expiryWeekday: 5,
  },
];

export function getIndexById(id: IndexId): MarketIndex {
  const found = INDICES.find((index) => index.id === id);
  if (!found) throw new Error(`Unknown index: ${id}`);
  return found;
}

export function indexChangePct(index: MarketIndex): number {
  return index.previousClose ? ((index.spot - index.previousClose) / index.previousClose) * 100 : 0;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const LABEL_FORMAT = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

/**
 * Deterministic list of upcoming weekly expiries starting from today.
 * Simulated calendar: every index expires on its configured weekday.
 */
export function getExpiries(index: MarketIndex, count = 4, now = new Date()): ExpiryOption[] {
  const today = startOfDay(now);
  const delta = (index.expiryWeekday - today.getDay() + 7) % 7;
  const first = new Date(today);
  first.setDate(today.getDate() + delta);

  const result: ExpiryOption[] = [];
  for (let i = 0; i < count; i += 1) {
    const date = new Date(first);
    date.setDate(first.getDate() + i * 7);
    const dte = Math.round((date.getTime() - today.getTime()) / 86_400_000);
    const isLastOfMonth =
      date.getMonth() !== new Date(date.getFullYear(), date.getMonth(), date.getDate() + 7).getMonth();
    result.push({
      date: toIsoDate(date),
      label: LABEL_FORMAT.format(date),
      dte,
      isMonthly: isLastOfMonth,
    });
  }
  return result;
}
