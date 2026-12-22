export type TradeSource = "AI" | "Manual";
export type TradeStatus = "open" | "closed";
export type TradeSide = "Buy" | "Sell";

export interface TradeLog {
  id: string;
  source: TradeSource;
  symbol: string;
  timeframe: string;
  side: TradeSide;
  qty: number;
  entry: number;
  exit?: number;
  stopLoss: number;
  target: number;
  target2?: number;
  target3?: number;
  tightSl?: number;
  trailingSl?: number;
  rr?: number;
  setup: string;
  setupView: string;
  logic: string;
  note: string;
  trigger?: string;
  warning?: string;
  planA?: string;
  planB?: string;
  ifPlan?: string;
  takeaway?: string;
  logicalEntry?: string;
  exitReason?: string;
  dedupeKey?: string;
  status: TradeStatus;
  pnl?: number;
  createdAt: string;
}

export interface PineVersion {
  version: number;
  code: string;
  savedAt: string;
  note: string;
}

export interface PineScriptRecord {
  id: string;
  title: string;
  category: string;
  description: string;
  code: string;
  builtIn: boolean;
  versions: PineVersion[];
}

export type AuditCategory = "settings" | "agent" | "trade" | "security" | "broker" | "testing";

export interface AuditEntry {
  id: string;
  timestamp: string;
  actor: "user" | "system" | "agent";
  category: AuditCategory;
  action: string;
  detail: string;
}

export interface BrokerFetchToggles {
  quotes: boolean;
  optionChain: boolean;
  holdings: boolean;
  positions: boolean;
  orders: boolean;
}

export interface BrokerConfig {
  primaryBroker: string;
  backupBroker: string;
  readOnly: boolean;
  connectedBrokers: string[];
  fetch: BrokerFetchToggles;
}

export interface ProviderConnectionConfig {
  id: string;
  providerId: string;
  label: string;
  baseUrl: string;
  model: string;
  fallbackModels: string[];
  status: "idle" | "connected" | "error";
}

export interface TestRun {
  id: string;
  name: string;
  instrument: string;
  strategy: string;
  dataSource: string;
  years: number;
  trades: number;
  winRate: number;
  netReturn: number;
  cagr: number;
  maxDd: number;
  profitFactor: number;
  sharpe: number;
  testReturn: number;
  verdict: string;
  notes: string;
  createdAt: string;
}

export interface ValidationResult {
  id: string;
  name: string;
  status: "pass" | "fail" | "warn";
  detail: string;
}
