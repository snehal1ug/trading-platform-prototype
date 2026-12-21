export type PageId =
  | "expiry"
  | "dashboard"
  | "radar"
  | "fno"
  | "news"
  | "broker"
  | "agent"
  | "trading"
  | "testing"
  | "validation";

export interface NavItem {
  id: PageId;
  label: string;
  icon: string;
  hint: string;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    title: "Market",
    items: [
      { id: "expiry", label: "Expiry Day", icon: "bolt", hint: "Max pain, straddle, pivots" },
      { id: "dashboard", label: "Dashboard", icon: "grid", hint: "Market overview" },
      { id: "radar", label: "Options Radar", icon: "radar", hint: "OI buildup buyer vs seller" },
      { id: "fno", label: "F&O Stocks", icon: "table", hint: "218 F&O universe" },
      { id: "news", label: "News & Impact", icon: "news", hint: "India and global impact" },
    ],
  },
  {
    title: "Trading",
    items: [
      { id: "broker", label: "Broker Connect", icon: "plug", hint: "Read-only by default" },
      { id: "agent", label: "AI Agent", icon: "bot", hint: "Providers and Pine library" },
      { id: "trading", label: "Paper Trading", icon: "book", hint: "Simulated orders and logs" },
    ],
  },
  {
    title: "System",
    items: [
      { id: "testing", label: "Testing Build", icon: "flask", hint: "5-year backtest" },
      { id: "validation", label: "Validation", icon: "shield", hint: "Security and audit" },
    ],
  },
];

export const PAGE_META: Record<PageId, { title: string; description: string }> = {
  expiry: {
    title: "Expiry Day",
    description: "Max pain, straddle/strangle pressure, pivot ladder and risk:reward for the selected index and expiry.",
  },
  dashboard: {
    title: "Dashboard",
    description: "Index cards, heatmap and bulls vs bears overview. Planned in the next frontend pass.",
  },
  radar: {
    title: "Options Radar",
    description: "OI buildup radar with buyer/seller classification and smart strike filters. Planned next.",
  },
  fno: {
    title: "F&O Stocks",
    description: "F&O universe table with option chain drill-down. Planned next.",
  },
  news: {
    title: "News & Impact",
    description: "Indian and global market news with impact badges. Planned next.",
  },
  broker: {
    title: "Broker Connect",
    description: "Zerodha, Kotak, Fyers, Upstox, mStock, Dhan and Groww connectors. Read-only by default, live orders locked.",
  },
  agent: {
    title: "AI Agent",
    description: "Agent control room, provider settings and Pine Script library. Planned next.",
  },
  trading: {
    title: "Paper Trading",
    description: "Simulated order pad, trade log form and trade log table. Planned next.",
  },
  testing: {
    title: "Testing Build",
    description: "Five-year strategy backtest, equity curve and leaderboard. Planned next.",
  },
  validation: {
    title: "Validation Center",
    description: "Secret scanning, kill switch and audit log. Planned next.",
  },
};
