/**
 * Typed client for the local backend (server/index.mjs).
 *
 * Security notes:
 *  - Session-only secrets (broker tokens, provider API keys) are passed in request
 *    headers for a single call and are never stored, logged or placed in URLs.
 *  - When the backend is not running the UI falls back to local/simulated mode.
 */
import type { VaultFetchKind } from "./vaultFetch";

export type { VaultFetchKind };

const API_BASE = ((import.meta.env.VITE_API_BASE as string | undefined) ?? "").replace(/\/$/, "");

export const BACKEND_UNAVAILABLE_MESSAGE = "Backend unavailable. Start it with `npm run server` and retry.";

export class ApiError extends Error {
  status: number;
  payload: unknown;

  constructor(message: string, status: number, payload?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

export interface ApiOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 15000);
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? "GET",
      headers: {
        ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(options.headers ?? {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    let payload: unknown = null;
    const text = await response.text();
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = text;
      }
    }
    if (!response.ok) {
      const payloadError =
        payload !== null && typeof payload === "object" && typeof (payload as { error?: unknown }).error === "string"
          ? (payload as { error: string }).error
          : null;
      // Dev-server proxies (and dead gateways) answer with an empty/HTML 5xx body when
      // the API process is not running. Treat that as "backend offline" (status 0), not
      // as a server bug the user needs to debug in DevTools.
      if (response.status >= 500 && !payloadError) {
        throw new ApiError(BACKEND_UNAVAILABLE_MESSAGE, 0, payload);
      }
      const message = payloadError ?? `Request failed with HTTP ${response.status}.`;
      throw new ApiError(message, response.status, payload);
    }
    return payload as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError("Request timed out. Check that the backend is responsive and try again.", 504);
    }
    throw new ApiError(BACKEND_UNAVAILABLE_MESSAGE, 0);
  } finally {
    clearTimeout(timeout);
  }
}

/* ------------------------------------------------------------------ */
/* Health, security, audit                                             */
/* ------------------------------------------------------------------ */

export interface ServerAgentSettings {
  killSwitch: boolean;
  sessionLocked: boolean;
  provider: string;
  model: string;
  fallbackChain: string[];
  connections: unknown[];
  updatedAt?: string;
}

export interface ServerHealth {
  ok: boolean;
  service: string;
  liveOrdersLocked: boolean;
  paperOnly: boolean;
  timestamp: string;
}

export interface ServerAuditEntry {
  id: string;
  category: "settings" | "agent" | "trade" | "broker" | "testing" | "security";
  action: string;
  detail: string;
  actor: string;
  timestamp: string;
}

export const fetchHealth = () => apiFetch<ServerHealth>("/api/health", { timeoutMs: 4000 });
export const fetchAgentSettings = () => apiFetch<ServerAgentSettings>("/api/agent/settings", { timeoutMs: 4000 });
export const patchAgentSettings = (patch: Record<string, unknown>) =>
  apiFetch<ServerAgentSettings>("/api/agent/settings", { method: "PATCH", body: patch });
export const postKillSwitch = (active: boolean) =>
  apiFetch<ServerAgentSettings>("/api/security/kill-switch", { method: "POST", body: { active } });
export const postSessionLock = (locked: boolean) =>
  apiFetch<ServerAgentSettings>("/api/security/session-lock", { method: "POST", body: { locked } });
export const fetchAuditLog = (params: { category?: string; q?: string; limit?: number } = {}) => {
  const search = new URLSearchParams();
  if (params.category) search.set("category", params.category);
  if (params.q) search.set("q", params.q);
  if (params.limit) search.set("limit", String(params.limit));
  const qs = search.toString();
  return apiFetch<{ entries: ServerAuditEntry[] }>(`/api/audit-log${qs ? `?${qs}` : ""}`, { timeoutMs: 5000 });
};

/* ------------------------------------------------------------------ */
/* Broker settings + live read-only connectors                         */
/* ------------------------------------------------------------------ */

export interface ServerBrokerSettings {
  primaryBroker: string;
  backupBroker: string;
  readOnly: boolean;
  connectedBrokers: string[];
  fetch: {
    quotes: boolean;
    optionChain: boolean;
    holdings: boolean;
    positions: boolean;
    orders: boolean;
  };
}

export interface ConnectorStatus {
  liveOrdersLocked: boolean;
  readOnly: boolean;
  primaryBroker: string;
  backupBroker: string;
  connectors: Array<{
    id: string;
    name: string;
    role: string;
    readOnly: boolean;
    auth: string;
    docs: string;
    implemented: boolean;
    configured: boolean;
    oauthUrlSupported: boolean;
    tokenRequired: boolean;
  }>;
  instruments: Array<{ symbol: string; name: string; kind: string }>;
}

export interface LiveQuote {
  symbol: string;
  name: string;
  lastPrice: number;
  source: string;
  instrumentKey: string;
}

export interface LiveQuotesResponse {
  data: LiveQuote[];
  source: string;
  fallbackUsed: boolean;
  attempts: Array<{ broker: string; ok: boolean; error?: string; ms?: number }>;
  fetchedAt: string;
  readOnly: boolean;
}

export interface LiveOptionChainResponse {
  data: {
    spot: number;
    expiry: string;
    source: string;
    chain: Array<{
      strike: number;
      callOI: number;
      putOI: number;
      callChangeOI: number;
      putChangeOI: number;
      callLTP: number;
      putLTP: number;
      callIV: number;
      putIV: number;
    }>;
  };
  source: string;
  fallbackUsed: boolean;
  attempts: Array<{ broker: string; ok: boolean; error?: string; ms?: number }>;
  fetchedAt: string;
  readOnly: boolean;
}

export const fetchBrokerSettings = () => apiFetch<ServerBrokerSettings>("/api/broker/settings", { timeoutMs: 4000 });
export const patchBrokerSettings = (patch: Record<string, unknown>) =>
  apiFetch<ServerBrokerSettings>("/api/broker/settings", { method: "PATCH", body: patch });
export const fetchConnectorStatus = () => apiFetch<ConnectorStatus>("/api/connectors/status", { timeoutMs: 4000 });
export const fetchOAuthUrl = (broker: string) =>
  apiFetch<{ broker: string; url: string; state: string; readOnly: boolean }>(
    `/api/connectors/oauth-url?broker=${encodeURIComponent(broker)}`,
    { timeoutMs: 4000 },
  );
export const fetchLiveQuotes = (
  symbols: string[],
  tokens: { upstoxToken?: string; dhanToken?: string; dhanClientId?: string },
  broker?: string,
) =>
  apiFetch<LiveQuotesResponse>("/api/connectors/quotes", {
    method: "POST",
    body: { symbols, ...(broker ? { broker } : {}) },
    headers: {
      ...(tokens.upstoxToken ? { "X-Upstox-Token": tokens.upstoxToken } : {}),
      ...(tokens.dhanToken ? { "X-Dhan-Token": tokens.dhanToken } : {}),
      ...(tokens.dhanClientId ? { "X-Dhan-Client-Id": tokens.dhanClientId } : {}),
    },
    timeoutMs: 12000,
  });
export const fetchLiveOptionChain = (
  symbol: string,
  expiry: string,
  tokens: { upstoxToken?: string; dhanToken?: string; dhanClientId?: string },
  broker?: string,
) =>
  apiFetch<LiveOptionChainResponse>("/api/connectors/option-chain", {
    method: "POST",
    body: { symbol, expiry, ...(broker ? { broker } : {}) },
    headers: {
      ...(tokens.upstoxToken ? { "X-Upstox-Token": tokens.upstoxToken } : {}),
      ...(tokens.dhanToken ? { "X-Dhan-Token": tokens.dhanToken } : {}),
      ...(tokens.dhanClientId ? { "X-Dhan-Client-Id": tokens.dhanClientId } : {}),
    },
    timeoutMs: 12000,
  });

/* ------------------------------------------------------------------ */
/* Trades                                                              */
/* ------------------------------------------------------------------ */

export interface ServerTrade {
  id: string;
  source: "AI" | "Manual";
  symbol: string;
  timeframe: string;
  side: "Buy" | "Sell";
  qty: number;
  entry: number;
  exit?: number;
  stopLoss: number;
  target: number;
  setup: string;
  setupView: string;
  logic: string;
  note: string;
  status: "open" | "closed";
  pnl?: number;
  createdAt: string;
  [key: string]: unknown;
}

export const fetchServerTrades = (params: { status?: string; source?: string } = {}) => {
  const search = new URLSearchParams();
  if (params.status) search.set("status", params.status);
  if (params.source) search.set("source", params.source);
  const qs = search.toString();
  return apiFetch<{ trades: ServerTrade[] }>(`/api/trades${qs ? `?${qs}` : ""}`, { timeoutMs: 5000 });
};
export const createServerTrade = (trade: Record<string, unknown>) =>
  apiFetch<{ trade: ServerTrade }>("/api/trades", { method: "POST", body: trade });
export const closeServerTrade = (id: string, exitPrice: number, exitReason?: string) =>
  apiFetch<{ trade: ServerTrade }>(`/api/trades/${encodeURIComponent(id)}/close`, {
    method: "PATCH",
    body: { exitPrice, exitReason },
  });
export const deleteServerTrade = (id: string) =>
  apiFetch<{ ok: boolean; id: string }>(`/api/trades/${encodeURIComponent(id)}`, { method: "DELETE" });

/* ------------------------------------------------------------------ */
/* Vault + backtest                                                    */
/* ------------------------------------------------------------------ */

export interface VaultFileRow {
  kind: string;
  tradeDate: string | null;
  filename: string;
  source: string;
  sourceUrl: string;
  downloadedAt: string;
  bytes: number;
  rowsImported: number;
  status: string;
  error: string;
}

export interface VaultStatus {
  loaded: boolean;
  realDataLoaded: boolean;
  filesStored: number;
  filesFailed: number;
  filesTotal: number;
  files: VaultFileRow[];
  dateRange: { fromDate: string | null; toDate: string | null };
  counts: {
    cash: number;
    fno: number;
    corporateActions: number;
    lotSizes: number;
    expiryCalendar: number;
  };
}

export interface VaultFetchFileResult {
  kind: "fno" | "cash";
  tradeDate: string;
  status: "stored" | "skipped" | "failed";
  rows: number;
  filename: string;
  url?: string;
  error?: string;
}

export interface VaultFetchResponse {
  date: string;
  kind: VaultFetchKind;
  results: VaultFetchFileResult[];
  stored: number;
  skipped: number;
  failed: number;
  rows: number;
  vault: VaultStatus;
}

export const fetchVaultStatus = () => apiFetch<VaultStatus>("/api/vault/status", { timeoutMs: 5000 });
export const fetchVaultBhavcopy = (input: { date: string; kind: VaultFetchKind; force?: boolean }) =>
  apiFetch<VaultFetchResponse>("/api/vault/fetch", {
    method: "POST",
    body: input,
    timeoutMs: 90000,
  });

export interface RealBacktestStrategyResult {
  strategyId: string;
  strategyName: string;
  description: string;
  params: string;
  metrics: {
    years: number;
    startEquity: number;
    finalEquity: number;
    netReturnPct: number;
    cagrPct: number;
    maxDrawdownPct: number;
    sharpe: number;
    trades: number;
    wins: number;
    losses: number;
    winRatePct: number;
    profitFactor: number;
    totalCosts: number;
  };
  inSample: {
    from: string;
    to: string;
    trades: number;
    netReturnPct: number;
    sharpe: number;
    winRatePct: number;
  };
  outOfSample: {
    from: string;
    to: string;
    trades: number;
    netReturnPct: number;
    sharpe: number;
    winRatePct: number;
  };
  equityCurve: Array<{ label: string; equity: number; drawdownPct: number }>;
  testReturn: number;
  verdict: string;
  proven: boolean;
  assumptions: string[];
}

export interface RealBacktestResponse {
  realData: boolean;
  instrument: string;
  strategyId: string;
  dataSource: string;
  years: number;
  costs: { brokeragePerTrade: number; slippageBps: number };
  bars: number;
  from: string;
  to: string;
  splitDate: string;
  results: RealBacktestStrategyResult[];
  leaderboard: Array<{
    strategyId: string;
    strategyName: string;
    netReturnPct: number;
    cagrPct: number;
    maxDrawdownPct: number;
    sharpe: number;
    winRatePct: number;
    profitFactor: number;
    trades: number;
    testReturn: number;
    verdict: string;
    rank: number;
  }>;
  message?: string;
}

export const runServerBacktest = (body: {
  instrument: string;
  strategyId?: string;
  years?: number;
  startEquity?: number;
  brokeragePerTrade?: number;
  slippageBps?: number;
}) => apiFetch<RealBacktestResponse>("/api/backtest/run", { method: "POST", body, timeoutMs: 30000 });

/* ------------------------------------------------------------------ */
/* Saved test runs                                                     */
/* ------------------------------------------------------------------ */

export const createServerTestRun = (run: Record<string, unknown>) =>
  apiFetch<{ testRun: unknown }>("/api/test-runs", { method: "POST", body: run });
export const fetchServerTestRuns = () => apiFetch<{ testRuns: unknown[] }>("/api/test-runs", { timeoutMs: 5000 });

/* ------------------------------------------------------------------ */
/* AI provider proxy (keys in headers only, never stored or logged)    */
/* ------------------------------------------------------------------ */

export interface ProviderModelsResponse {
  models: string[];
  fetchedAt: string;
  count: number;
}

export interface ChatResponse {
  content: string;
  modelUsed: string;
  attempts: Array<{ model: string; ok: boolean; status?: number; error?: string; ms?: number }>;
  fetchedAt: string;
}

export const fetchProviderModels = (baseUrl: string, apiKey?: string) =>
  apiFetch<ProviderModelsResponse>("/api/ai/models", {
    method: "POST",
    body: { baseUrl },
    headers: apiKey ? { "X-Provider-Key": apiKey } : {},
    timeoutMs: 15000,
  });

export const chatWithFallback = (body: {
  baseUrl: string;
  model: string;
  fallbackModels?: string[];
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  maxTokens?: number;
  apiKey?: string;
}) => {
  const { apiKey, ...payload } = body;
  return apiFetch<ChatResponse>("/api/ai/chat", {
    method: "POST",
    body: payload,
    headers: apiKey ? { "X-Provider-Key": apiKey } : {},
    timeoutMs: 45000,
  });
};
