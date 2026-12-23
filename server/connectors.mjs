/**
 * Read-only live market-data connectors for Upstox (primary) and Dhan (backup).
 *
 * Security rules:
 *  - Access tokens are accepted per request only (headers) and are NEVER stored,
 *    logged, returned or included in audit entries.
 *  - Only read-only market-data endpoints are implemented. No order endpoints exist.
 *  - On timeout, network error, 429 or 5xx from the primary, the backup connector
 *    is tried next (fallback chain).
 *
 * Endpoints follow official docs:
 *  Upstox: GET https://api.upstox.com/v2/market-quote/ltp?instrument_key=...
 *          GET https://api.upstox.com/v2/option/chain?instrument_key=...&expiry_date=...
 *          OAuth: https://api.upstox.com/v2/login/authorization/dialog
 *  Dhan:   POST https://api.dhan.co/v2/marketfeed/ltp  (access-token + client-id headers)
 *          POST https://api.dhan.co/v2/optionchain
 */

export const UPSTOX_BASE_URL = "https://api.upstox.com/v2";
export const DHAN_BASE_URL = "https://api.dhan.co/v2";
export const UPSTOX_AUTH_URL = "https://api.upstox.com/v2/login/authorization/dialog";

export const LIVE_CONNECTORS = {
  upstox: {
    id: "upstox",
    name: "Upstox",
    role: "primary",
    readOnly: true,
    auth: "oauth",
    docs: "https://upstox.com/developer/api-documentation/",
  },
  dhan: {
    id: "dhan",
    name: "Dhan",
    role: "backup",
    readOnly: true,
    auth: "access-token",
    docs: "https://dhanhq.co/docs/v2/",
  },
};

export const LIVE_CONNECTOR_IDS = Object.keys(LIVE_CONNECTORS);

/** Resolve the user-chosen live-data broker for one request. */
export function selectLiveConnectors({ requested, primary = "upstox", backup = "dhan" } = {}) {
  if (requested === undefined || requested === null || requested === "") {
    return { primary, backup };
  }
  const id = String(requested).trim().toLowerCase();
  if (!LIVE_CONNECTOR_IDS.includes(id)) {
    throw new ConnectorError(
      `Live read-only connectors are only implemented for ${LIVE_CONNECTOR_IDS.join(" and ")}. ${id || "That broker"} stays OAuth-planned/simulated in this prototype.`,
      { status: 400, fallbackEligible: false },
    );
  }
  const fallback = LIVE_CONNECTOR_IDS.find((item) => item !== id) ?? id;
  return { primary: id, backup: fallback };
}

/** Curated instrument catalogue with official broker identifiers. */
export const INSTRUMENT_CATALOG = [
  {
    symbol: "NIFTY",
    name: "NIFTY 50",
    kind: "index",
    upstoxKey: "NSE_INDEX|Nifty 50",
    dhanSegment: "IDX_I",
    dhanSecurityId: 13,
  },
  {
    symbol: "BANKNIFTY",
    name: "BANK NIFTY",
    kind: "index",
    upstoxKey: "NSE_INDEX|Nifty Bank",
    dhanSegment: "IDX_I",
    dhanSecurityId: 25,
  },
  {
    symbol: "FINNIFTY",
    name: "FINNIFTY",
    kind: "index",
    upstoxKey: "NSE_INDEX|Nifty Fin Service",
    dhanSegment: "IDX_I",
    dhanSecurityId: 27,
  },
  {
    symbol: "MIDCPNIFTY",
    name: "MIDCAP NIFTY",
    kind: "index",
    upstoxKey: "NSE_INDEX|NIFTY MID SELECT",
    dhanSegment: "IDX_I",
    dhanSecurityId: 442,
  },
  {
    symbol: "SENSEX",
    name: "SENSEX",
    kind: "index",
    upstoxKey: "BSE_INDEX|SENSEX",
    dhanSegment: "IDX_I",
    dhanSecurityId: 51,
  },
  {
    symbol: "RELIANCE",
    name: "Reliance Industries",
    kind: "stock",
    upstoxKey: "NSE_EQ|INE002A01018",
    dhanSegment: "NSE_EQ",
    dhanSecurityId: 2885,
  },
  {
    symbol: "HDFCBANK",
    name: "HDFC Bank",
    kind: "stock",
    upstoxKey: "NSE_EQ|INE040A01034",
    dhanSegment: "NSE_EQ",
    dhanSecurityId: 1333,
  },
  {
    symbol: "ICICIBANK",
    name: "ICICI Bank",
    kind: "stock",
    upstoxKey: "NSE_EQ|INE090A01021",
    dhanSegment: "NSE_EQ",
    dhanSecurityId: 4963,
  },
  {
    symbol: "INFY",
    name: "Infosys",
    kind: "stock",
    upstoxKey: "NSE_EQ|INE009A01021",
    dhanSegment: "NSE_EQ",
    dhanSecurityId: 1594,
  },
  {
    symbol: "TCS",
    name: "TCS",
    kind: "stock",
    upstoxKey: "NSE_EQ|INE467B01029",
    dhanSegment: "NSE_EQ",
    dhanSecurityId: 11536,
  },
];

const CATALOG_BY_SYMBOL = new Map(INSTRUMENT_CATALOG.map((item) => [item.symbol, item]));

export function resolveInstrument(symbol) {
  const key = String(symbol ?? "").trim().toUpperCase();
  return CATALOG_BY_SYMBOL.get(key) ?? null;
}

export class ConnectorError extends Error {
  constructor(message, { status = 502, broker = null, fallbackEligible = true } = {}) {
    super(message);
    this.name = "ConnectorError";
    this.status = status;
    this.broker = broker;
    this.fallbackEligible = fallbackEligible;
  }
}

function isFallbackStatus(status) {
  return status === 401 || status === 403 || status === 408 || status === 425 || status === 429 || status >= 500;
}

async function fetchJson(fetchImpl, url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, { ...options, signal: controller.signal });
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (!response.ok) {
      const detail =
        payload?.error?.message ??
        payload?.error?.short_message ??
        payload?.message ??
        payload?.error_description ??
        `HTTP ${response.status}`;
      throw new ConnectorError(`HTTP ${response.status}: ${String(detail).slice(0, 160)}`, {
        status: response.status === 429 ? 429 : 502,
        fallbackEligible: isFallbackStatus(response.status),
      });
    }
    return payload;
  } catch (error) {
    if (error instanceof ConnectorError) throw error;
    const aborted = error?.name === "AbortError";
    throw new ConnectorError(aborted ? `Request timed out after ${timeoutMs}ms` : "Network error contacting broker", {
      status: aborted ? 504 : 502,
      fallbackEligible: true,
    });
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* Upstox (read-only)                                                  */
/* ------------------------------------------------------------------ */

export function buildUpstoxQuotesUrl(symbols) {
  const keys = symbols.map((symbol) => resolveInstrument(symbol)?.upstoxKey).filter(Boolean);
  if (!keys.length) throw new ConnectorError("No supported instruments requested.", { status: 400 });
  const params = new URLSearchParams({ instrument_key: keys.join(",") });
  return `${UPSTOX_BASE_URL}/market-quote/ltp?${params.toString()}`;
}

export async function fetchUpstoxQuotes({ symbols, accessToken, fetchImpl = fetch, timeoutMs = 8000 }) {
  if (!accessToken) throw new ConnectorError("Upstox access token is required (session-only).", { status: 401, broker: "upstox" });
  const url = buildUpstoxQuotesUrl(symbols);
  const payload = await fetchJson(
    fetchImpl,
    url,
    { method: "GET", headers: { Accept: "application/json", Authorization: `Bearer ${accessToken}` } },
    timeoutMs,
  );
  const data = payload?.data ?? {};
  const byToken = new Map();
  for (const entry of Object.values(data)) {
    if (entry && typeof entry === "object" && entry.instrument_token) {
      byToken.set(entry.instrument_token, entry);
    }
  }
  const quotes = [];
  for (const symbol of symbols) {
    const instrument = resolveInstrument(symbol);
    if (!instrument) continue;
    const entry = byToken.get(instrument.upstoxKey);
    if (!entry) continue;
    quotes.push({
      symbol: instrument.symbol,
      name: instrument.name,
      lastPrice: Number(entry.last_price),
      source: "upstox",
      instrumentKey: instrument.upstoxKey,
    });
  }
  if (!quotes.length) throw new ConnectorError("Upstox returned no quotes for the requested instruments.", { broker: "upstox" });
  return quotes;
}

export function buildUpstoxOptionChainUrl(symbol, expiry) {
  const instrument = resolveInstrument(symbol);
  if (!instrument) throw new ConnectorError(`Unsupported symbol: ${symbol}`, { status: 400 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(expiry ?? ""))) {
    throw new ConnectorError("expiry must be YYYY-MM-DD.", { status: 400 });
  }
  const params = new URLSearchParams({ instrument_key: instrument.upstoxKey, expiry_date: expiry });
  return `${UPSTOX_BASE_URL}/option/chain?${params.toString()}`;
}

export function normalizeUpstoxOptionChain(payload) {
  const rows = Array.isArray(payload?.data) ? payload.data : [];
  const chain = rows
    .map((row) => {
      const call = row?.call_options ?? {};
      const put = row?.put_options ?? {};
      const callMd = call.market_data ?? {};
      const putMd = put.market_data ?? {};
      const callGreeks = call.option_greeks ?? {};
      const putGreeks = put.option_greeks ?? {};
      const callOI = Number(callMd.oi) || 0;
      const putOI = Number(putMd.oi) || 0;
      return {
        strike: Number(row?.strike_price) || 0,
        callOI,
        putOI,
        callChangeOI: callOI - (Number(callMd.prev_oi) || 0),
        putChangeOI: putOI - (Number(putMd.prev_oi) || 0),
        callLTP: Number(callMd.ltp) || 0,
        putLTP: Number(putMd.ltp) || 0,
        callClose: Number(callMd.close_price) || 0,
        putClose: Number(putMd.close_price) || 0,
        callIV: Number(callGreeks.iv) || 0,
        putIV: Number(putGreeks.iv) || 0,
        callDelta: Number(callGreeks.delta) || 0,
        putDelta: Number(putGreeks.delta) || 0,
        callTheta: Number(callGreeks.theta) || 0,
        putTheta: Number(putGreeks.theta) || 0,
      };
    })
    .filter((row) => row.strike > 0)
    .sort((a, b) => a.strike - b.strike);
  const spot = Number(rows[0]?.underlying_spot_price) || 0;
  const expiry = rows[0]?.expiry ?? "";
  return { spot, expiry, chain };
}

export async function fetchUpstoxOptionChain({ symbol, expiry, accessToken, fetchImpl = fetch, timeoutMs = 8000 }) {
  if (!accessToken) throw new ConnectorError("Upstox access token is required (session-only).", { status: 401, broker: "upstox" });
  const url = buildUpstoxOptionChainUrl(symbol, expiry);
  const payload = await fetchJson(
    fetchImpl,
    url,
    { method: "GET", headers: { Accept: "application/json", Authorization: `Bearer ${accessToken}` } },
    timeoutMs,
  );
  const normalized = normalizeUpstoxOptionChain(payload);
  if (!normalized.chain.length) throw new ConnectorError("Upstox returned an empty option chain.", { broker: "upstox" });
  return { ...normalized, source: "upstox" };
}

/* ------------------------------------------------------------------ */
/* Dhan (read-only backup)                                             */
/* ------------------------------------------------------------------ */

function dhanHeaders({ accessToken, clientId }) {
  if (!accessToken) throw new ConnectorError("Dhan access token is required (session-only).", { status: 401, broker: "dhan" });
  if (!clientId) throw new ConnectorError("Dhan client id is required (session-only).", { status: 401, broker: "dhan" });
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    "access-token": accessToken,
    "client-id": clientId,
  };
}

export function buildDhanLtpBody(symbols) {
  const body = {};
  for (const symbol of symbols) {
    const instrument = resolveInstrument(symbol);
    if (!instrument) continue;
    if (!body[instrument.dhanSegment]) body[instrument.dhanSegment] = [];
    body[instrument.dhanSegment].push(instrument.dhanSecurityId);
  }
  if (!Object.keys(body).length) throw new ConnectorError("No supported instruments requested.", { status: 400 });
  return body;
}

export async function fetchDhanQuotes({ symbols, accessToken, clientId, fetchImpl = fetch, timeoutMs = 8000 }) {
  const headers = dhanHeaders({ accessToken, clientId });
  const body = buildDhanLtpBody(symbols);
  const payload = await fetchJson(
    fetchImpl,
    `${DHAN_BASE_URL}/marketfeed/ltp`,
    { method: "POST", headers, body: JSON.stringify(body) },
    timeoutMs,
  );
  const data = payload?.data ?? {};
  const quotes = [];
  for (const symbol of symbols) {
    const instrument = resolveInstrument(symbol);
    if (!instrument) continue;
    const segment = data[instrument.dhanSegment];
    if (!segment) continue;
    const entry = segment[String(instrument.dhanSecurityId)] ?? segment[instrument.dhanSecurityId];
    if (!entry) continue;
    const lastPrice = Number(entry.last_price ?? entry.LTP);
    if (!Number.isFinite(lastPrice)) continue;
    quotes.push({
      symbol: instrument.symbol,
      name: instrument.name,
      lastPrice,
      source: "dhan",
      instrumentKey: `${instrument.dhanSegment}:${instrument.dhanSecurityId}`,
    });
  }
  if (!quotes.length) throw new ConnectorError("Dhan returned no quotes for the requested instruments.", { broker: "dhan" });
  return quotes;
}

export function normalizeDhanOptionChain(payload) {
  const data = payload?.data ?? {};
  const spot = Number(data.last_price) || 0;
  const oc = data.oc ?? {};
  const chain = Object.entries(oc)
    .map(([strikeKey, legs]) => {
      const ce = legs?.ce ?? {};
      const pe = legs?.pe ?? {};
      return {
        strike: Number(strikeKey) || 0,
        callOI: Number(ce.oi) || 0,
        putOI: Number(pe.oi) || 0,
        callChangeOI: Number(ce.oi_change) || 0,
        putChangeOI: Number(pe.oi_change) || 0,
        callLTP: Number(ce.last_price) || 0,
        putLTP: Number(pe.last_price) || 0,
        callClose: 0,
        putClose: 0,
        callIV: Number(ce.implied_volatility) || 0,
        putIV: Number(pe.implied_volatility) || 0,
        callDelta: Number(ce.greeks?.delta) || 0,
        putDelta: Number(pe.greeks?.delta) || 0,
        callTheta: Number(ce.greeks?.theta) || 0,
        putTheta: Number(pe.greeks?.theta) || 0,
      };
    })
    .filter((row) => row.strike > 0)
    .sort((a, b) => a.strike - b.strike);
  return { spot, expiry: "", chain };
}

export async function fetchDhanOptionChain({ symbol, expiry, accessToken, clientId, fetchImpl = fetch, timeoutMs = 8000 }) {
  const headers = dhanHeaders({ accessToken, clientId });
  const instrument = resolveInstrument(symbol);
  if (!instrument) throw new ConnectorError(`Unsupported symbol: ${symbol}`, { status: 400 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(expiry ?? ""))) {
    throw new ConnectorError("expiry must be YYYY-MM-DD.", { status: 400 });
  }
  const payload = await fetchJson(
    fetchImpl,
    `${DHAN_BASE_URL}/optionchain`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        UnderlyingScrip: instrument.dhanSecurityId,
        UnderlyingSeg: instrument.dhanSegment,
        Expiry: expiry,
      }),
    },
    timeoutMs,
  );
  const normalized = normalizeDhanOptionChain(payload);
  if (!normalized.chain.length) throw new ConnectorError("Dhan returned an empty option chain.", { broker: "dhan" });
  return { ...normalized, expiry, source: "dhan" };
}

/* ------------------------------------------------------------------ */
/* Fallback orchestration                                              */
/* ------------------------------------------------------------------ */

function connectorFor(brokerId) {
  if (brokerId === "upstox") {
    return {
      id: "upstox",
      quotes: ({ symbols, tokens, fetchImpl, timeoutMs }) =>
        fetchUpstoxQuotes({ symbols, accessToken: tokens.upstoxToken, fetchImpl, timeoutMs }),
      optionChain: ({ symbol, expiry, tokens, fetchImpl, timeoutMs }) =>
        fetchUpstoxOptionChain({ symbol, expiry, accessToken: tokens.upstoxToken, fetchImpl, timeoutMs }),
      ready: (tokens) => Boolean(tokens.upstoxToken),
    };
  }
  if (brokerId === "dhan") {
    return {
      id: "dhan",
      quotes: ({ symbols, tokens, fetchImpl, timeoutMs }) =>
        fetchDhanQuotes({
          symbols,
          accessToken: tokens.dhanToken,
          clientId: tokens.dhanClientId,
          fetchImpl,
          timeoutMs,
        }),
      optionChain: ({ symbol, expiry, tokens, fetchImpl, timeoutMs }) =>
        fetchDhanOptionChain({
          symbol,
          expiry,
          accessToken: tokens.dhanToken,
          clientId: tokens.dhanClientId,
          fetchImpl,
          timeoutMs,
        }),
      ready: (tokens) => Boolean(tokens.dhanToken && tokens.dhanClientId),
    };
  }
  return null;
}

async function runWithFallback({ operation, primary, backup, args, fetchImpl, timeoutMs }) {
  const order = [primary, backup].filter((id, idx, arr) => id && arr.indexOf(id) === idx);
  const attempts = [];
  let lastError = null;

  for (const brokerId of order) {
    const connector = connectorFor(brokerId);
    if (!connector) {
      attempts.push({ broker: brokerId, ok: false, error: "Connector not implemented for live read-only feed." });
      continue;
    }
    if (!connector.ready(args.tokens)) {
      const message =
        brokerId === "upstox"
          ? "No Upstox session token supplied."
          : "No Dhan session token/client id supplied.";
      attempts.push({ broker: brokerId, ok: false, error: message });
      lastError = new ConnectorError(message, { status: 401, broker: brokerId, fallbackEligible: true });
      continue;
    }
    const started = Date.now();
    try {
      const result = await connector[operation]({ ...args, fetchImpl, timeoutMs });
      attempts.push({ broker: brokerId, ok: true, ms: Date.now() - started });
      return {
        data: result,
        source: brokerId,
        fallbackUsed: attempts.filter((attempt) => attempt.broker !== brokerId && attempt.ok === false).length > 0,
        attempts,
        fetchedAt: new Date().toISOString(),
        readOnly: true,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      attempts.push({ broker: brokerId, ok: false, error: message, ms: Date.now() - started });
      lastError = error;
      if (error instanceof ConnectorError && !error.fallbackEligible) break;
    }
  }

  const status = lastError?.status && lastError.status >= 400 ? Math.min(lastError.status, 502) : 502;
  const failure = new ConnectorError(
    lastError ? `Live read-only feed failed: ${lastError.message}` : "No live connector is configured.",
    { status, fallbackEligible: false },
  );
  failure.attempts = attempts;
  throw failure;
}

export function fetchLiveQuotes({
  symbols,
  primary = "upstox",
  backup = "dhan",
  tokens = {},
  fetchImpl = fetch,
  timeoutMs = 8000,
}) {
  const cleanSymbols = [...new Set((symbols ?? []).map((s) => String(s).trim().toUpperCase()).filter(Boolean))];
  if (!cleanSymbols.length) throw new ConnectorError("symbols must contain at least one symbol.", { status: 400 });
  const unsupported = cleanSymbols.filter((symbol) => !resolveInstrument(symbol));
  if (unsupported.length) {
    throw new ConnectorError(`Unsupported instrument(s): ${unsupported.join(", ")}.`, { status: 400 });
  }
  return runWithFallback({
    operation: "quotes",
    primary,
    backup,
    args: { symbols: cleanSymbols, tokens },
    fetchImpl,
    timeoutMs,
  });
}

export function fetchLiveOptionChain({
  symbol,
  expiry,
  primary = "upstox",
  backup = "dhan",
  tokens = {},
  fetchImpl = fetch,
  timeoutMs = 8000,
}) {
  const cleanSymbol = String(symbol ?? "").trim().toUpperCase();
  if (!resolveInstrument(cleanSymbol)) {
    throw new ConnectorError(`Unsupported instrument: ${symbol}`, { status: 400 });
  }
  return runWithFallback({
    operation: "optionChain",
    primary,
    backup,
    args: { symbol: cleanSymbol, expiry, tokens },
    fetchImpl,
    timeoutMs,
  });
}

/* ------------------------------------------------------------------ */
/* OAuth URL builders (no secrets in URLs beyond public client id)     */
/* ------------------------------------------------------------------ */

export function buildUpstoxOAuthUrl({ clientId, redirectUri, state }) {
  if (!clientId || !redirectUri) {
    throw new ConnectorError("UPSTOX_CLIENT_ID and UPSTOX_REDIRECT_URI must be configured in server env.", { status: 400 });
  }
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    state: state ?? "tp-state",
  });
  return `${UPSTOX_AUTH_URL}?${params.toString()}`;
}

export function connectorStatus(env = process.env) {
  return {
    liveOrdersLocked: env.LIVE_ORDERS_LOCKED !== "false" || env.OWNER_LIVE_APPROVAL !== "approved",
    readOnly: true,
    connectors: [
      {
        ...LIVE_CONNECTORS.upstox,
        implemented: true,
        configured: Boolean(env.UPSTOX_CLIENT_ID && env.UPSTOX_REDIRECT_URI),
        oauthUrlSupported: true,
        tokenRequired: true,
      },
      {
        ...LIVE_CONNECTORS.dhan,
        implemented: true,
        configured: Boolean(env.DHAN_CLIENT_ID),
        oauthUrlSupported: false,
        tokenRequired: true,
      },
    ],
    instruments: INSTRUMENT_CATALOG.map(({ symbol, name, kind }) => ({ symbol, name, kind })),
  };
}
