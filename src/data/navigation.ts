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
    description:
      "Max pain, momentum vs sideways prediction, entry/stop alerts, straddle/strangle pressure, Greeks watcher, time-decay seller view, pivot ladder and risk:reward for the selected index and expiry.",
  },
  dashboard: {
    title: "Dashboard",
    description: "Indian and global index cards, sector/global heatmaps, bulls vs bears breadth, top movers and money flow.",
  },
  radar: {
    title: "Options Radar",
    description: "OI buildup radar with buyer/seller views, buildup/covering colours, PCR, OI walls and smart strike filters.",
  },
  fno: {
    title: "F&O Stocks",
    description: "218-stock F&O universe plus NSE/BSE indices with search, sector filter, sorting, buildup badges and heatmap colours.",
  },
  news: {
    title: "News & Impact",
    description: "Global, India and major-impact market headlines with High/Medium/Low impact badges.",
  },
  broker: {
    title: "Broker Connect",
    description: "Zerodha, Kotak, Fyers, Upstox, mStock, Dhan and Groww OAuth-only connectors with primary/backup selection, fetch toggles and read-only lock.",
  },
  agent: {
    title: "AI Agent",
    description: "Agent control room with kill switch and session lock, multi-provider model fallback settings and copyable Pine Script library.",
  },
  trading: {
    title: "Paper Trading",
    description: "Simulated paper order pad with SL-side and risk-% validation, R:R preview, persistent trade logs and realised P&L.",
  },
  testing: {
    title: "Testing Build",
    description: "Five-year model-simulated NIFTY/BANKNIFTY/Full F&O backtests with equity curve, strategy leaderboard and saved runs.",
  },
  validation: {
    title: "Validation Center",
    description: "In-browser run-all-tests suite, kill switch and session lock controls, searchable audit log and local secret scanning.",
  },
};
