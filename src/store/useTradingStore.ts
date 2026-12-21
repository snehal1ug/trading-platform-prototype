import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type {
  AuditCategory,
  AuditEntry,
  BrokerConfig,
  BrokerFetchToggles,
  ProviderConnectionConfig,
  TestRun,
  TradeLog,
  TradeSide,
  TradeSource,
} from "../types/trade";

interface NewTradeInput {
  source: TradeSource;
  symbol: string;
  timeframe: string;
  side: TradeSide;
  qty: number;
  entry: number;
  stopLoss: number;
  target: number;
  setup: string;
  setupView: string;
  logic: string;
  note: string;
}

interface TradingState {
  killSwitch: boolean;
  sessionLocked: boolean;
  trades: TradeLog[];
  auditLog: AuditEntry[];
  broker: BrokerConfig;
  providerConnections: ProviderConnectionConfig[];
  testRuns: TestRun[];
  addTrade: (input: NewTradeInput) => TradeLog;
  closeTrade: (id: string, exitPrice: number) => void;
  deleteTrade: (id: string) => void;
  setKillSwitch: (active: boolean, reason?: string) => void;
  setSessionLocked: (locked: boolean) => void;
  updateBroker: (patch: Partial<BrokerConfig>, detail: string) => void;
  toggleFetch: (key: keyof BrokerFetchToggles) => void;
  setBrokerConnected: (brokerId: string, connected: boolean) => void;
  addProviderConnection: (connection: ProviderConnectionConfig) => void;
  updateProviderConnection: (id: string, patch: Partial<ProviderConnectionConfig>) => void;
  removeProviderConnection: (id: string) => void;
  addTestRun: (run: TestRun) => void;
  addAudit: (category: AuditCategory, action: string, detail: string, actor?: AuditEntry["actor"]) => void;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function computePnl(side: TradeSide, entry: number, exit: number, qty: number): number {
  return side === "Buy" ? (exit - entry) * qty : (entry - exit) * qty;
}

const SEED_TRADES: TradeLog[] = [
  {
    id: "trd_seed_1",
    source: "Manual",
    symbol: "NIFTY",
    timeframe: "15m",
    side: "Buy",
    qty: 75,
    entry: 182.4,
    stopLoss: 142,
    target: 242,
    setup: "Max Pain Bounce",
    setupView: "Bullish",
    logic: "Spot below max pain, put OI wall at 26,400; long ATM CE on retest.",
    note: "Simulated paper trade",
    status: "open",
    createdAt: "2026-12-22T04:12:00.000Z",
  },
  {
    id: "trd_seed_2",
    source: "AI",
    symbol: "BANKNIFTY",
    timeframe: "5m",
    side: "Sell",
    qty: 35,
    entry: 262.5,
    exit: 204,
    stopLoss: 325,
    target: 180,
    setup: "Straddle Pressure Short",
    setupView: "Bearish",
    logic: "Call OI heavy at ATM; short 59,000 PE into expiry decay.",
    note: "Closed simulated paper trade",
    status: "closed",
    pnl: (262.5 - 204) * 35,
    createdAt: "2026-12-21T06:30:00.000Z",
  },
  {
    id: "trd_seed_3",
    source: "Manual",
    symbol: "RELIANCE",
    timeframe: "1h",
    side: "Buy",
    qty: 500,
    entry: 21.8,
    stopLoss: 16.5,
    target: 34,
    setup: "Long Buildup",
    setupView: "Bullish",
    logic: "Price + OI rising together; breakout above pivot with volume.",
    note: "Simulated paper trade",
    status: "open",
    createdAt: "2026-12-22T05:05:00.000Z",
  },
];

const SEED_AUDIT: AuditEntry[] = [
  {
    id: "aud_seed_1",
    timestamp: "2026-12-22T03:45:00.000Z",
    actor: "system",
    category: "security",
    action: "Read-only mode enabled",
    detail: "Live orders are locked by default until owner approval after paper + backtest validation.",
  },
  {
    id: "aud_seed_2",
    timestamp: "2026-12-22T03:46:00.000Z",
    actor: "system",
    category: "broker",
    action: "Primary / backup brokers configured",
    detail: "Primary: Upstox (read-only) · Backup: Dhan (read-only).",
  },
  {
    id: "aud_seed_3",
    timestamp: "2026-12-22T03:47:00.000Z",
    actor: "system",
    category: "settings",
    action: "Simulated data mode",
    detail: "All quotes, OI and backtests are simulated until the data vault and live feed are connected.",
  },
];

const DEFAULT_BROKER: BrokerConfig = {
  primaryBroker: "upstox",
  backupBroker: "dhan",
  readOnly: true,
  connectedBrokers: [],
  fetch: { quotes: true, optionChain: true, holdings: true, positions: true, orders: false },
};

export const useTradingStore = create<TradingState>()(
  persist(
    (set, get) => {
      const audit = (
        category: AuditCategory,
        action: string,
        detail: string,
        actor: AuditEntry["actor"] = "user",
      ): AuditEntry => ({
        id: makeId("aud"),
        timestamp: nowIso(),
        actor,
        category,
        action,
        detail,
      });

      return {
        killSwitch: false,
        sessionLocked: false,
        trades: SEED_TRADES,
        auditLog: SEED_AUDIT,
        broker: DEFAULT_BROKER,
        providerConnections: [],
        testRuns: [],

        addAudit: (category, action, detail, actor = "user") =>
          set((state) => ({ auditLog: [audit(category, action, detail, actor), ...state.auditLog].slice(0, 250) })),

        addTrade: (input) => {
          const trade: TradeLog = {
            ...input,
            id: makeId("trd"),
            status: "open",
            createdAt: nowIso(),
          };
          const entry = audit(
            "trade",
            "Paper trade opened",
            `${trade.side} ${trade.symbol} qty ${trade.qty} @ ${trade.entry} · SL ${trade.stopLoss} · Target ${trade.target}`,
          );
          set((state) => ({
            trades: [trade, ...state.trades],
            auditLog: [entry, ...state.auditLog].slice(0, 250),
          }));
          return trade;
        },

        closeTrade: (id, exitPrice) => {
          const state = get();
          const trade = state.trades.find((item) => item.id === id);
          if (!trade || trade.status === "closed" || !Number.isFinite(exitPrice) || exitPrice <= 0) return;
          const pnl = computePnl(trade.side, trade.entry, exitPrice, trade.qty);
          const entry = audit(
            "trade",
            "Paper trade closed",
            `${trade.side} ${trade.symbol} exit ${exitPrice} · P&L ₹${pnl.toFixed(2)}`,
          );
          set((prev) => ({
            trades: prev.trades.map((item) =>
              item.id === id ? { ...item, status: "closed", exit: exitPrice, pnl } : item,
            ),
            auditLog: [entry, ...prev.auditLog].slice(0, 250),
          }));
        },

        deleteTrade: (id) => {
          const trade = get().trades.find((item) => item.id === id);
          if (!trade) return;
          const entry = audit("trade", "Paper trade deleted", `${trade.side} ${trade.symbol} qty ${trade.qty}`);
          set((prev) => ({
            trades: prev.trades.filter((item) => item.id !== id),
            auditLog: [entry, ...prev.auditLog].slice(0, 250),
          }));
        },

        setKillSwitch: (active, reason) => {
          const entry = audit(
            "security",
            active ? "KILL SWITCH ACTIVATED" : "Kill switch released",
            active
              ? reason ?? "AI agent and paper auto-trading stopped instantly."
              : "AI agent and paper auto-trading may resume.",
          );
          set((prev) => ({ killSwitch: active, auditLog: [entry, ...prev.auditLog].slice(0, 250) }));
        },

        setSessionLocked: (locked) => {
          const entry = audit("security", locked ? "Session locked" : "Session unlocked", "Session lock toggled by user.");
          set((prev) => ({ sessionLocked: locked, auditLog: [entry, ...prev.auditLog].slice(0, 250) }));
        },

        updateBroker: (patch, detail) => {
          const entry = audit("broker", "Broker settings updated", detail);
          set((prev) => ({
            broker: { ...prev.broker, ...patch },
            auditLog: [entry, ...prev.auditLog].slice(0, 250),
          }));
        },

        toggleFetch: (key) => {
          const prevValue = get().broker.fetch[key];
          const entry = audit("broker", "Fetch toggle changed", `${key}: ${prevValue ? "on" : "off"} → ${prevValue ? "off" : "on"}`);
          set((prev) => ({
            broker: { ...prev.broker, fetch: { ...prev.broker.fetch, [key]: !prevValue } },
            auditLog: [entry, ...prev.auditLog].slice(0, 250),
          }));
        },

        setBrokerConnected: (brokerId, connected) => {
          const entry = audit(
            "broker",
            connected ? "Broker connected (read-only)" : "Broker disconnected",
            `Broker: ${brokerId}. OAuth/redirect only; no password, PIN or TOTP collected.`,
          );
          set((prev) => {
            const next = connected
              ? Array.from(new Set([...prev.broker.connectedBrokers, brokerId]))
              : prev.broker.connectedBrokers.filter((id) => id !== brokerId);
            return {
              broker: { ...prev.broker, connectedBrokers: next },
              auditLog: [entry, ...prev.auditLog].slice(0, 250),
            };
          });
        },

        addProviderConnection: (connection) => {
          const entry = audit("agent", "AI provider connection added", `${connection.label} · ${connection.baseUrl} · model ${connection.model}`);
          set((prev) => ({
            providerConnections: [...prev.providerConnections, connection],
            auditLog: [entry, ...prev.auditLog].slice(0, 250),
          }));
        },

        updateProviderConnection: (id, patch) => {
          const entry = audit("agent", "AI provider connection updated", `Connection ${id} updated (model/fallback/status).`);
          set((prev) => ({
            providerConnections: prev.providerConnections.map((conn) => (conn.id === id ? { ...conn, ...patch } : conn)),
            auditLog: [entry, ...prev.auditLog].slice(0, 250),
          }));
        },

        removeProviderConnection: (id) => {
          const target = get().providerConnections.find((conn) => conn.id === id);
          const entry = audit("agent", "AI provider connection removed", target ? target.label : id);
          set((prev) => ({
            providerConnections: prev.providerConnections.filter((conn) => conn.id !== id),
            auditLog: [entry, ...prev.auditLog].slice(0, 250),
          }));
        },

        addTestRun: (run) => {
          const entry = audit("testing", "Backtest run saved", `${run.instrument} · ${run.strategy} · ${run.dataSource}`);
          set((prev) => ({
            testRuns: [run, ...prev.testRuns],
            auditLog: [entry, ...prev.auditLog].slice(0, 250),
          }));
        },
      };
    },
    {
      name: "tp-prototype-store-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        killSwitch: state.killSwitch,
        trades: state.trades,
        auditLog: state.auditLog,
        broker: state.broker,
        providerConnections: state.providerConnections,
        testRuns: state.testRuns,
      }),
    },
  ),
);
