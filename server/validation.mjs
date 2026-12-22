/**
 * Pure validation and sanitisation helpers for the backend API.
 * No database access here so every rule can be unit-tested directly.
 */

export const BROKER_IDS = ["zerodha", "kotak", "fyers", "upstox", "mstock", "dhan", "groww"];
export const AUDIT_CATEGORIES = ["settings", "agent", "trade", "broker", "testing", "security"];
export const INSTRUMENTS = ["NIFTY", "BANKNIFTY", "Full F&O"];

const FORBIDDEN_SECRET_KEYS = [
  "apikey",
  "api_key",
  "apiSecret",
  "api_secret",
  "secret",
  "token",
  "accessToken",
  "access_token",
  "refreshToken",
  "refresh_token",
  "password",
  "passwd",
  "pin",
  "totp",
  "totpSecret",
  "totp_secret",
  "clientSecret",
  "client_secret",
];

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ValidationError";
    this.status = 400;
  }
}

export function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireObject(input, label = "Request body") {
  if (!isPlainObject(input)) throw new ValidationError(`${label} must be a JSON object.`);
  return input;
}

function hasForbiddenSecretKey(input) {
  if (!isPlainObject(input)) return false;
  return Object.keys(input).some((key) => {
    const lower = key.toLowerCase();
    return FORBIDDEN_SECRET_KEYS.some((item) => item.toLowerCase() === lower);
  });
}

function assertNoSecrets(input, label) {
  if (hasForbiddenSecretKey(input)) {
    throw new ValidationError(
      `${label} must not contain API keys, tokens, passwords, PINs or TOTP secrets. Keys are UI-only and never accepted by the server.`,
    );
  }
}

function finiteNumber(value, field, { min = -Infinity, max = Infinity, exclusiveMin = false } = {}) {
  const num = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof num !== "number" || !Number.isFinite(num)) {
    throw new ValidationError(`${field} must be a finite number.`);
  }
  if (exclusiveMin ? num <= min : num < min) {
    throw new ValidationError(`${field} must be ${exclusiveMin ? "greater than" : "at least"} ${min}.`);
  }
  if (num > max) throw new ValidationError(`${field} must be at most ${max}.`);
  return num;
}

function text(value, field, { maxLength = 240, required = false } = {}) {
  if (value === undefined || value === null) {
    if (required) throw new ValidationError(`${field} is required.`);
    return "";
  }
  if (typeof value !== "string") throw new ValidationError(`${field} must be a string.`);
  const trimmed = value.trim();
  if (required && !trimmed) throw new ValidationError(`${field} is required.`);
  if (trimmed.length > maxLength) throw new ValidationError(`${field} must be ${maxLength} characters or fewer.`);
  return trimmed;
}

function booleanFlag(value, field) {
  if (typeof value !== "boolean") throw new ValidationError(`${field} must be true or false.`);
  return value;
}

/* ------------------------------------------------------------------ */
/* Trades                                                              */
/* ------------------------------------------------------------------ */

export function validateTradeInput(input, { defaultMaxRiskPct = 5, hardMaxRiskPct = 25 } = {}) {
  requireObject(input, "Trade");
  assertNoSecrets(input, "Trade");

  const source = input.source;
  if (source !== "AI" && source !== "Manual") {
    throw new ValidationError("source must be 'AI' or 'Manual'.");
  }
  const side = input.side;
  if (side !== "Buy" && side !== "Sell") {
    throw new ValidationError("side must be 'Buy' or 'Sell'.");
  }

  const symbol = text(input.symbol, "symbol", { required: true, maxLength: 40 }).toUpperCase();
  if (!/^[A-Z0-9&._ -]+$/.test(symbol)) throw new ValidationError("symbol contains invalid characters.");

  const timeframe = text(input.timeframe, "timeframe", { maxLength: 20 }) || "15m";
  const qty = finiteNumber(input.qty, "qty", { min: 0, exclusiveMin: true, max: 1_000_000 });
  const entry = finiteNumber(input.entry ?? input.entryPrice, "entry", { min: 0, exclusiveMin: true, max: 10_000_000 });
  const stopLoss = finiteNumber(input.stopLoss ?? input.stop_loss, "stopLoss", {
    min: 0,
    exclusiveMin: true,
    max: 10_000_000,
  });
  const target = finiteNumber(input.target ?? input.takeProfit ?? input.take_profit, "target", {
    min: 0,
    exclusiveMin: true,
    max: 10_000_000,
  });

  if (stopLoss === entry) throw new ValidationError("stopLoss cannot equal entry.");
  if (target === entry) throw new ValidationError("target cannot equal entry.");

  if (side === "Buy") {
    if (stopLoss >= entry) throw new ValidationError("Buy trade: stopLoss must be BELOW entry.");
    if (target <= entry) throw new ValidationError("Buy trade: target must be ABOVE entry.");
  } else {
    if (stopLoss <= entry) throw new ValidationError("Sell trade: stopLoss must be ABOVE entry.");
    if (target >= entry) throw new ValidationError("Sell trade: target must be BELOW entry.");
  }

  const maxRiskPct =
    input.maxRiskPct === undefined || input.maxRiskPct === null || input.maxRiskPct === ""
      ? defaultMaxRiskPct
      : finiteNumber(input.maxRiskPct, "maxRiskPct", { min: 0, exclusiveMin: true, max: hardMaxRiskPct });
  if (maxRiskPct > hardMaxRiskPct) {
    throw new ValidationError(`maxRiskPct cannot exceed the hard limit of ${hardMaxRiskPct}%.`);
  }

  const riskPct = (Math.abs(entry - stopLoss) / entry) * 100;
  if (riskPct > maxRiskPct) {
    throw new ValidationError(
      `Risk ${riskPct.toFixed(2)}% exceeds the ${maxRiskPct.toFixed(2)}% limit. Tighten the stop loss or raise the limit (hard cap ${hardMaxRiskPct}%).`,
    );
  }

  const dedupeKey =
    input.dedupeKey === undefined || input.dedupeKey === null || input.dedupeKey === ""
      ? null
      : text(input.dedupeKey, "dedupeKey", { maxLength: 120 });

  const optionalPrice = (value, field) => {
    if (value === undefined || value === null || value === "") return null;
    return finiteNumber(value, field, { min: 0, exclusiveMin: true, max: 10_000_000 });
  };
  const target2 = optionalPrice(input.target2, "target2");
  const target3 = optionalPrice(input.target3, "target3");
  const tightSl = optionalPrice(input.tightSl ?? input.tight_sl, "tightSl");
  const trailingSl = optionalPrice(input.trailingSl ?? input.trailing_sl, "trailingSl");
  const rr =
    input.rr === undefined || input.rr === null || input.rr === ""
      ? Number((Math.abs(target - entry) / Math.abs(entry - stopLoss)).toFixed(2))
      : finiteNumber(input.rr, "rr", { min: 0, max: 10_000 });

  return {
    source,
    symbol,
    timeframe,
    side,
    qty,
    entryPrice: entry,
    stopLoss,
    takeProfit: target,
    target2,
    target3,
    tightSl,
    trailingSl,
    rr,
    setupName: text(input.setup ?? input.setupName ?? input.setup_name, "setup", { maxLength: 120 }),
    setupView: text(input.setupView ?? input.setup_view, "setupView", { maxLength: 40 }),
    logic: text(input.logic, "logic", { maxLength: 500 }),
    note: text(input.note, "note", { maxLength: 500 }),
    trigger: text(input.trigger, "trigger", { maxLength: 300 }),
    warning: text(input.warning, "warning", { maxLength: 300 }),
    planA: text(input.planA ?? input.plan_a, "planA", { maxLength: 400 }),
    planB: text(input.planB ?? input.plan_b, "planB", { maxLength: 400 }),
    ifPlan: text(input.ifPlan ?? input.if_plan, "ifPlan", { maxLength: 400 }),
    takeaway: text(input.takeaway, "takeaway", { maxLength: 400 }),
    logicalEntry: text(input.logicalEntry ?? input.logical_entry, "logicalEntry", { maxLength: 400 }),
    dedupeKey,
  };
}

export function validateCloseInput(input) {
  requireObject(input, "Close request");
  const exitPrice = finiteNumber(input.exitPrice ?? input.exit ?? input.exit_price, "exitPrice", {
    min: 0,
    exclusiveMin: true,
    max: 10_000_000,
  });
  const exitReason = text(input.exitReason ?? input.exit_reason, "exitReason", { maxLength: 300 });
  return { exitPrice, exitReason };
}

export function computePnl({ side, entryPrice, exitPrice, qty }) {
  const diff = side === "Buy" ? exitPrice - entryPrice : entryPrice - exitPrice;
  return Number((diff * qty).toFixed(2));
}

export function mapTradeRow(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    source: row.source,
    symbol: row.symbol,
    timeframe: row.timeframe,
    side: row.side,
    qty: row.qty,
    entry: row.entry_price,
    exit: row.exit_price ?? undefined,
    stopLoss: row.stop_loss,
    target: row.take_profit,
    target2: row.target2 ?? undefined,
    target3: row.target3 ?? undefined,
    tightSl: row.tight_sl ?? undefined,
    trailingSl: row.trailing_sl ?? undefined,
    rr: row.rr ?? undefined,
    setup: row.setup_name,
    setupView: row.setup_view,
    logic: row.logic,
    note: row.note,
    trigger: row.trigger ?? "",
    warning: row.warning ?? "",
    planA: row.plan_a ?? "",
    planB: row.plan_b ?? "",
    ifPlan: row.if_plan ?? "",
    takeaway: row.takeaway ?? "",
    logicalEntry: row.logical_entry ?? "",
    exitReason: row.exit_reason ?? "",
    status: row.status,
    pnl: row.pnl ?? undefined,
    createdAt: row.created_at,
  };
}

/* ------------------------------------------------------------------ */
/* Broker settings                                                     */
/* ------------------------------------------------------------------ */

export function validateBrokerPatch(input, { allowLiveOrders = false } = {}) {
  requireObject(input, "Broker settings");
  assertNoSecrets(input, "Broker settings");

  const allowed = [
    "primaryBroker",
    "backupBroker",
    "connectedBrokers",
    "fetch",
    "fetchQuotes",
    "fetchOptionChain",
    "fetchHoldings",
    "fetchPositions",
    "fetchOrders",
    "readOnly",
    "read_only",
  ];
  for (const key of Object.keys(input)) {
    if (!allowed.includes(key)) throw new ValidationError(`Unknown broker setting: ${key}.`);
  }

  const patch = {};

  const brokerField = (value, field) => {
    if (typeof value !== "string" || !BROKER_IDS.includes(value)) {
      throw new ValidationError(`${field} must be one of: ${BROKER_IDS.join(", ")}.`);
    }
    return value;
  };

  if (input.primaryBroker !== undefined) patch.primaryBroker = brokerField(input.primaryBroker, "primaryBroker");
  if (input.backupBroker !== undefined) patch.backupBroker = brokerField(input.backupBroker, "backupBroker");

  if (input.connectedBrokers !== undefined) {
    if (!Array.isArray(input.connectedBrokers)) throw new ValidationError("connectedBrokers must be an array.");
    const unique = [];
    for (const item of input.connectedBrokers) {
      const id = brokerField(item, "connectedBrokers[]");
      if (!unique.includes(id)) unique.push(id);
    }
    patch.connectedBrokers = unique;
  }

  const fetchInput = isPlainObject(input.fetch) ? input.fetch : {};
  const fetchKeys = {
    quotes: "fetchQuotes",
    optionChain: "fetchOptionChain",
    holdings: "fetchHoldings",
    positions: "fetchPositions",
    orders: "fetchOrders",
  };
  for (const [apiKey, column] of Object.entries(fetchKeys)) {
    const camel = column;
    const value = fetchInput[apiKey] !== undefined ? fetchInput[apiKey] : input[camel];
    if (value !== undefined) {
      const flag = booleanFlag(value, camel);
      if (apiKey === "orders" && flag) {
        throw new ValidationError("Order fetching is locked off while live orders are disabled.");
      }
      patch[column] = flag;
    }
  }

  const readOnlyInput = input.readOnly !== undefined ? input.readOnly : input.read_only;
  if (readOnlyInput !== undefined) {
    const flag = booleanFlag(readOnlyInput, "readOnly");
    if (!flag && !allowLiveOrders) {
      throw new ValidationError(
        "Live orders are LOCKED. readOnly cannot be turned off until the owner explicitly approves live trading after paper + backtest validation.",
      );
    }
    patch.readOnly = flag;
  }

  if (!Object.keys(patch).length) throw new ValidationError("No valid broker settings provided.");
  return patch;
}

export function mapBrokerRow(row) {
  if (!row) return null;
  return {
    primaryBroker: row.primary_broker,
    backupBroker: row.backup_broker,
    readOnly: Boolean(row.read_only),
    connectedBrokers: JSON.parse(row.connected_brokers || "[]"),
    fetch: {
      quotes: Boolean(row.fetch_quotes),
      optionChain: Boolean(row.fetch_option_chain),
      holdings: Boolean(row.fetch_holdings),
      positions: Boolean(row.fetch_positions),
      orders: Boolean(row.fetch_orders),
    },
  };
}

/* ------------------------------------------------------------------ */
/* Agent settings / provider connections                               */
/* ------------------------------------------------------------------ */

function sanitizeConnection(connection, index) {
  if (!isPlainObject(connection)) throw new ValidationError(`connections[${index}] must be an object.`);
  assertNoSecrets(connection, `connections[${index}]`);

  const allowed = ["id", "providerId", "label", "baseUrl", "model", "fallbackModels", "status"];
  for (const key of Object.keys(connection)) {
    if (!allowed.includes(key)) throw new ValidationError(`Unknown connection field: ${key}.`);
  }

  const id = text(connection.id, `connections[${index}].id`, { required: true, maxLength: 80 });
  const providerId = text(connection.providerId, `connections[${index}].providerId`, { required: true, maxLength: 40 });
  const label = text(connection.label, `connections[${index}].label`, { required: true, maxLength: 80 });
  const baseUrl = text(connection.baseUrl, `connections[${index}].baseUrl`, { required: true, maxLength: 300 });
  let parsedUrl;
  try {
    parsedUrl = new URL(baseUrl);
  } catch {
    throw new ValidationError(`connections[${index}].baseUrl must be a valid URL.`);
  }
  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    throw new ValidationError(`connections[${index}].baseUrl must use http or https.`);
  }
  const model = text(connection.model, `connections[${index}].model`, { required: true, maxLength: 120 });
  const fallbackModels = connection.fallbackModels === undefined ? [] : connection.fallbackModels;
  if (!Array.isArray(fallbackModels) || fallbackModels.length > 20) {
    throw new ValidationError(`connections[${index}].fallbackModels must be an array of up to 20 model ids.`);
  }
  const fallbacks = fallbackModels.map((item, fbIdx) =>
    text(item, `connections[${index}].fallbackModels[${fbIdx}]`, { required: true, maxLength: 120 }),
  );
  const status = connection.status === undefined ? "idle" : connection.status;
  if (!["idle", "connected", "error"].includes(status)) {
    throw new ValidationError(`connections[${index}].status must be idle, connected or error.`);
  }
  return { id, providerId, label, baseUrl, model, fallbackModels: fallbacks, status };
}

export function sanitizeAgentPatch(input) {
  requireObject(input, "Agent settings");
  assertNoSecrets(input, "Agent settings");

  const allowed = ["killSwitch", "sessionLocked", "provider", "model", "fallbackChain", "connections"];
  for (const key of Object.keys(input)) {
    if (!allowed.includes(key)) throw new ValidationError(`Unknown agent setting: ${key}.`);
  }

  const patch = {};
  if (input.killSwitch !== undefined) patch.killSwitch = booleanFlag(input.killSwitch, "killSwitch");
  if (input.sessionLocked !== undefined) patch.sessionLocked = booleanFlag(input.sessionLocked, "sessionLocked");
  if (input.provider !== undefined) patch.provider = text(input.provider, "provider", { required: true, maxLength: 40 });
  if (input.model !== undefined) patch.model = text(input.model, "model", { maxLength: 120 });
  if (input.fallbackChain !== undefined) {
    if (!Array.isArray(input.fallbackChain) || input.fallbackChain.length > 20) {
      throw new ValidationError("fallbackChain must be an array of up to 20 model ids.");
    }
    patch.fallbackChain = input.fallbackChain.map((item, idx) =>
      text(item, `fallbackChain[${idx}]`, { required: true, maxLength: 120 }),
    );
  }
  if (input.connections !== undefined) {
    if (!Array.isArray(input.connections) || input.connections.length > 20) {
      throw new ValidationError("connections must be an array of up to 20 entries.");
    }
    patch.connections = input.connections.map((item, idx) => sanitizeConnection(item, idx));
  }

  if (!Object.keys(patch).length) throw new ValidationError("No valid agent settings provided.");
  return patch;
}

export function mapAgentRow(row) {
  if (!row) return null;
  return {
    killSwitch: Boolean(row.kill_switch),
    sessionLocked: Boolean(row.session_locked),
    provider: row.provider,
    model: row.model,
    fallbackChain: JSON.parse(row.fallback_chain || "[]"),
    connections: JSON.parse(row.connections || "[]"),
    updatedAt: row.updated_at,
  };
}

/* ------------------------------------------------------------------ */
/* Test runs                                                           */
/* ------------------------------------------------------------------ */

export function validateTestRunInput(input) {
  requireObject(input, "Test run");
  assertNoSecrets(input, "Test run");

  const instrument = input.instrument;
  if (!INSTRUMENTS.includes(instrument)) {
    throw new ValidationError(`instrument must be one of: ${INSTRUMENTS.join(", ")}.`);
  }

  const name = text(input.name, "name", { required: true, maxLength: 160 });
  const strategy = text(input.strategy, "strategy", { required: true, maxLength: 120 });
  const dataSource = text(input.dataSource ?? input.data_source, "dataSource", { required: true, maxLength: 160 });
  const years = finiteNumber(input.years, "years", { min: 1, max: 10 });
  const trades = Math.round(finiteNumber(input.trades ?? 0, "trades", { min: 0, max: 1_000_000 }));
  const winRate = finiteNumber(input.winRate ?? 0, "winRate", { min: 0, max: 100 });
  const netReturn = finiteNumber(input.netReturn ?? 0, "netReturn", { min: -100, max: 100_000 });
  const cagr = finiteNumber(input.cagr ?? 0, "cagr", { min: -100, max: 100_000 });
  const maxDd = finiteNumber(input.maxDd ?? 0, "maxDd", { min: 0, max: 100 });
  const profitFactor = finiteNumber(input.profitFactor ?? 0, "profitFactor", { min: 0, max: 100_000 });
  const sharpe = finiteNumber(input.sharpe ?? 0, "sharpe", { min: -100, max: 100 });
  const testReturn = finiteNumber(input.testReturn ?? 0, "testReturn", { min: 0, max: 100 });
  const verdict = text(input.verdict, "verdict", { maxLength: 60 });
  const notes = text(input.notes, "notes", { maxLength: 1000 });
  const params = text(input.params, "params", { maxLength: 1000 });

  return {
    name,
    instrument,
    strategy,
    dataSource,
    years,
    params,
    trades,
    winRate,
    netReturn,
    cagr,
    maxDd,
    profitFactor,
    sharpe,
    testReturn,
    verdict,
    notes,
  };
}

export function mapTestRunRow(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    name: row.name,
    instrument: row.instrument,
    strategy: row.strategy,
    dataSource: row.data_source,
    years: row.years,
    params: row.params,
    trades: row.trades,
    winRate: row.win_rate,
    netReturn: row.net_return,
    cagr: row.cagr,
    maxDd: row.max_dd,
    profitFactor: row.profit_factor,
    sharpe: row.sharpe,
    testReturn: row.test_return,
    verdict: row.verdict,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

export function mapAuditRow(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    category: row.category,
    action: row.action,
    detail: row.detail,
    actor: row.actor,
    timestamp: row.created_at,
  };
}
