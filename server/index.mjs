#!/usr/bin/env node
/**
 * Minimal dependency-free API server for the trading platform prototype.
 * Uses Node's built-in node:sqlite. No secrets are accepted, stored or logged.
 * Live order placement does not exist in this prototype.
 */
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";
import { DEFAULT_DB_PATH, migrate, openDatabase } from "./db.mjs";
import { vaultStatus } from "./vault.mjs";
import { fetchBhavcopyDate, normalizeVaultFetchRequest } from "./vaultFetch.mjs";
import { AiProxyError, chatWithFallback, fetchProviderModels } from "./ai.mjs";
import { runRealBacktest } from "./backtest.mjs";
import {
  ConnectorError,
  buildUpstoxOAuthUrl,
  connectorStatus,
  fetchLiveOptionChain,
  fetchLiveQuotes,
  selectLiveConnectors,
} from "./connectors.mjs";
import {
  AUDIT_CATEGORIES,
  ValidationError,
  computePnl,
  mapAgentRow,
  mapAuditRow,
  mapBrokerRow,
  mapTestRunRow,
  mapTradeRow,
  sanitizeAgentPatch,
  validateBrokerPatch,
  validateCloseInput,
  validateTestRunInput,
  validateTradeInput,
} from "./validation.mjs";

const MAX_BODY_BYTES = 128 * 1024;
const DEFAULT_PORT = 8787;
const DIST_DIR = resolve(process.cwd(), "dist");
const pendingVaultFetches = new Set();

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".map": "application/json; charset=utf-8",
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(body);
}

function sendNoContent(res) {
  res.writeHead(204, { "Cache-Control": "no-store" });
  res.end();
}

function readJsonBody(req) {
  return new Promise((resolvePromise, reject) => {
    const chunks = [];
    let size = 0;
    let done = false;
    req.on("data", (chunk) => {
      if (done) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        done = true;
        reject(Object.assign(new Error("Request body too large."), { status: 413 }));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (done) return;
      done = true;
      if (!chunks.length) {
        resolvePromise({});
        return;
      }
      try {
        resolvePromise(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new ValidationError("Request body must be valid JSON."));
      }
    });
    req.on("error", (error) => {
      if (done) return;
      done = true;
      reject(error);
    });
  });
}

function getAgentRow(db) {
  return db.prepare("SELECT * FROM agent_settings WHERE id = 1").get();
}

function isSessionLocked(db) {
  return Boolean(getAgentRow(db)?.session_locked);
}

function isKillSwitchActive(db) {
  return Boolean(getAgentRow(db)?.kill_switch);
}

function logAudit(db, category, action, detail, actor = "local") {
  db.prepare("INSERT INTO audit_log (category, action, detail, actor) VALUES (?, ?, ?, ?)").run(
    category,
    action,
    detail,
    actor,
  );
}

function ensureUnlocked(db) {
  if (isSessionLocked(db)) {
    throw Object.assign(new Error("Session is locked. Unlock the session before making changes."), { status: 423 });
  }
}

function liveOrdersAllowed() {
  // Hard lock: only an explicit owner approval env + unlocked flag could enable it.
  // The prototype ships with LIVE_ORDERS_LOCKED=true and no order placement routes.
  return process.env.LIVE_ORDERS_LOCKED === "false" && process.env.OWNER_LIVE_APPROVAL === "approved";
}

function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new ValidationError("Invalid numeric id.");
  return id;
}

function clampLimit(raw, fallback = 100, max = 500) {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.min(Math.floor(value), max);
}

/* ------------------------------------------------------------------ */
/* Route handlers                                                      */
/* ------------------------------------------------------------------ */

async function handleRequest(db, req, res, url) {
  const method = req.method ?? "GET";
  const path = url.pathname;

  if (path === "/api/health" && method === "GET") {
    sendJson(res, 200, {
      ok: true,
      service: "trading-platform-prototype",
      liveOrdersLocked: !liveOrdersAllowed(),
      paperOnly: true,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  /* ---------- Security controls ---------- */

  if (path === "/api/security/kill-switch" && method === "POST") {
    const body = await readJsonBody(req);
    if (typeof body.active !== "boolean") throw new ValidationError("active must be true or false.");
    if (!body.active) ensureUnlocked(db);
    db.prepare("UPDATE agent_settings SET kill_switch = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = 1").run(
      body.active ? 1 : 0,
    );
    logAudit(
      db,
      "security",
      body.active ? "Kill switch activated" : "Kill switch released",
      body.active
        ? "AI agent and paper auto-trading stopped immediately; new paper trades blocked."
        : "Kill switch released; paper trading re-enabled.",
    );
    sendJson(res, 200, mapAgentRow(getAgentRow(db)));
    return;
  }

  if (path === "/api/security/session-lock" && method === "POST") {
    const body = await readJsonBody(req);
    if (typeof body.locked !== "boolean") throw new ValidationError("locked must be true or false.");
    db.prepare("UPDATE agent_settings SET session_locked = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = 1").run(
      body.locked ? 1 : 0,
    );
    logAudit(
      db,
      "security",
      body.locked ? "Session locked" : "Session unlocked",
      body.locked ? "Settings, agent, broker and trade changes blocked until unlock." : "Workspace unlocked.",
    );
    sendJson(res, 200, mapAgentRow(getAgentRow(db)));
    return;
  }

  /* ---------- Agent settings ---------- */

  if (path === "/api/agent/settings" && method === "GET") {
    sendJson(res, 200, mapAgentRow(getAgentRow(db)));
    return;
  }

  if (path === "/api/agent/settings" && method === "PATCH") {
    ensureUnlocked(db);
    const patch = sanitizeAgentPatch(await readJsonBody(req));
    const sets = [];
    const values = [];
    if (patch.killSwitch !== undefined) {
      sets.push("kill_switch = ?");
      values.push(patch.killSwitch ? 1 : 0);
    }
    if (patch.sessionLocked !== undefined) {
      sets.push("session_locked = ?");
      values.push(patch.sessionLocked ? 1 : 0);
    }
    if (patch.provider !== undefined) {
      sets.push("provider = ?");
      values.push(patch.provider);
    }
    if (patch.model !== undefined) {
      sets.push("model = ?");
      values.push(patch.model);
    }
    if (patch.fallbackChain !== undefined) {
      sets.push("fallback_chain = ?");
      values.push(JSON.stringify(patch.fallbackChain));
    }
    if (patch.connections !== undefined) {
      sets.push("connections = ?");
      values.push(JSON.stringify(patch.connections));
    }
    sets.push("updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')");
    db.prepare(`UPDATE agent_settings SET ${sets.join(", ")} WHERE id = 1`).run(...values);
    logAudit(
      db,
      "agent",
      "Agent settings updated",
      `Provider ${patch.provider ?? "unchanged"}; connections ${patch.connections ? patch.connections.length : "unchanged"}; API keys never accepted.`,
    );
    sendJson(res, 200, mapAgentRow(getAgentRow(db)));
    return;
  }

  /* ---------- Trades ---------- */

  if (path === "/api/trades" && method === "GET") {
    const status = url.searchParams.get("status");
    const source = url.searchParams.get("source");
    const limit = clampLimit(url.searchParams.get("limit"), 200);
    const clauses = [];
    const params = [];
    if (status) {
      if (!["open", "closed"].includes(status)) throw new ValidationError("status must be open or closed.");
      clauses.push("status = ?");
      params.push(status);
    }
    if (source) {
      if (!["AI", "Manual"].includes(source)) throw new ValidationError("source must be AI or Manual.");
      clauses.push("source = ?");
      params.push(source);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = db.prepare(`SELECT * FROM trade_logs ${where} ORDER BY id DESC LIMIT ?`).all(...params, limit);
    sendJson(res, 200, { trades: rows.map(mapTradeRow) });
    return;
  }

  if (path === "/api/trades" && method === "POST") {
    ensureUnlocked(db);
    if (isKillSwitchActive(db)) {
      throw Object.assign(
        new Error("Kill switch is active. Release it before opening new paper trades."),
        { status: 423 },
      );
    }
    const trade = validateTradeInput(await readJsonBody(req), { defaultMaxRiskPct: 5, hardMaxRiskPct: 25 });
    let result;
    try {
      result = db
        .prepare(
          `INSERT INTO trade_logs
            (source, symbol, timeframe, side, qty, entry_price, stop_loss, take_profit, target2, target3, tight_sl, trailing_sl, rr,
             setup_name, setup_view, logic, note, trigger, warning, plan_a, plan_b, if_plan, takeaway, logical_entry, status, dedupe_key)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`,
        )
        .run(
          trade.source,
          trade.symbol,
          trade.timeframe,
          trade.side,
          trade.qty,
          trade.entryPrice,
          trade.stopLoss,
          trade.takeProfit,
          trade.target2,
          trade.target3,
          trade.tightSl,
          trade.trailingSl,
          trade.rr,
          trade.setupName,
          trade.setupView,
          trade.logic,
          trade.note,
          trade.trigger,
          trade.warning,
          trade.planA,
          trade.planB,
          trade.ifPlan,
          trade.takeaway,
          trade.logicalEntry,
          trade.dedupeKey,
        );
    } catch (error) {
      if (String(error?.message ?? "").includes("UNIQUE")) {
        throw Object.assign(new Error("A trade with this dedupeKey already exists."), { status: 409 });
      }
      throw error;
    }
    const id = Number(result.lastInsertRowid);
    logAudit(
      db,
      "trade",
      "Paper trade opened",
      `${trade.side} ${trade.symbol} × ${trade.qty} @ ${trade.entryPrice} (SL ${trade.stopLoss}, target ${trade.takeProfit}, source ${trade.source}).`,
    );
    const row = db.prepare("SELECT * FROM trade_logs WHERE id = ?").get(id);
    sendJson(res, 201, { trade: mapTradeRow(row) });
    return;
  }

  const closeMatch = /^\/api\/trades\/(\d+)\/close$/.exec(path);
  if (closeMatch && method === "PATCH") {
    ensureUnlocked(db);
    const id = parseId(closeMatch[1]);
    const existing = db.prepare("SELECT * FROM trade_logs WHERE id = ?").get(id);
    if (!existing) throw Object.assign(new Error("Trade not found."), { status: 404 });
    if (existing.status === "closed") throw Object.assign(new Error("Trade is already closed."), { status: 409 });
    const { exitPrice, exitReason } = validateCloseInput(await readJsonBody(req));
    const pnl = computePnl({
      side: existing.side,
      entryPrice: existing.entry_price,
      exitPrice,
      qty: existing.qty,
    });
    db.prepare(
      "UPDATE trade_logs SET status = 'closed', exit_price = ?, pnl = ?, exit_reason = ? WHERE id = ?",
    ).run(exitPrice, pnl, exitReason, id);
    logAudit(
      db,
      "trade",
      "Paper trade closed",
      `#${id} ${existing.side} ${existing.symbol} exit ${exitPrice} → P&L ₹${pnl.toFixed(2)}${exitReason ? ` · reason: ${exitReason}` : ""}.`,
    );
    const row = db.prepare("SELECT * FROM trade_logs WHERE id = ?").get(id);
    sendJson(res, 200, { trade: mapTradeRow(row) });
    return;
  }

  const tradeMatch = /^\/api\/trades\/(\d+)$/.exec(path);
  if (tradeMatch && method === "DELETE") {
    ensureUnlocked(db);
    const id = parseId(tradeMatch[1]);
    const existing = db.prepare("SELECT * FROM trade_logs WHERE id = ?").get(id);
    if (!existing) throw Object.assign(new Error("Trade not found."), { status: 404 });
    db.prepare("DELETE FROM trade_logs WHERE id = ?").run(id);
    logAudit(db, "trade", "Paper trade deleted", `#${id} ${existing.side} ${existing.symbol} × ${existing.qty} removed.`);
    sendJson(res, 200, { ok: true, id: String(id) });
    return;
  }

  /* ---------- Broker settings ---------- */

  if (path === "/api/broker/settings" && method === "GET") {
    sendJson(res, 200, mapBrokerRow(db.prepare("SELECT * FROM broker_settings WHERE id = 1").get()));
    return;
  }

  if (path === "/api/broker/settings" && method === "PATCH") {
    ensureUnlocked(db);
    const patch = validateBrokerPatch(await readJsonBody(req), { allowLiveOrders: liveOrdersAllowed() });
    const columnMap = {
      primaryBroker: "primary_broker",
      backupBroker: "backup_broker",
      connectedBrokers: "connected_brokers",
      fetchQuotes: "fetch_quotes",
      fetchOptionChain: "fetch_option_chain",
      fetchHoldings: "fetch_holdings",
      fetchPositions: "fetch_positions",
      fetchOrders: "fetch_orders",
      readOnly: "read_only",
    };
    const sets = [];
    const values = [];
    for (const [key, column] of Object.entries(columnMap)) {
      if (patch[key] === undefined) continue;
      sets.push(`${column} = ?`);
      if (key === "connectedBrokers") values.push(JSON.stringify(patch[key]));
      else if (typeof patch[key] === "boolean") values.push(patch[key] ? 1 : 0);
      else values.push(patch[key]);
    }
    db.prepare(`UPDATE broker_settings SET ${sets.join(", ")} WHERE id = 1`).run(...values);
    logAudit(
      db,
      "broker",
      "Broker settings updated",
      `Primary ${patch.primaryBroker ?? "unchanged"}; backup ${patch.backupBroker ?? "unchanged"}; read-only ${patch.readOnly === false ? "requested OFF" : "locked ON"}.`,
    );
    sendJson(res, 200, mapBrokerRow(db.prepare("SELECT * FROM broker_settings WHERE id = 1").get()));
    return;
  }

  /* ---------- Test runs ---------- */

  if (path === "/api/test-runs" && method === "GET") {
    const limit = clampLimit(url.searchParams.get("limit"), 100);
    const rows = db.prepare("SELECT * FROM test_runs ORDER BY id DESC LIMIT ?").all(limit);
    sendJson(res, 200, { testRuns: rows.map(mapTestRunRow) });
    return;
  }

  if (path === "/api/test-runs" && method === "POST") {
    ensureUnlocked(db);
    const run = validateTestRunInput(await readJsonBody(req));
    const result = db
      .prepare(
        `INSERT INTO test_runs
          (name, instrument, strategy, data_source, years, params, trades, win_rate, net_return, cagr, max_dd, profit_factor, sharpe, test_return, verdict, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        run.name,
        run.instrument,
        run.strategy,
        run.dataSource,
        run.years,
        run.params,
        run.trades,
        run.winRate,
        run.netReturn,
        run.cagr,
        run.maxDd,
        run.profitFactor,
        run.sharpe,
        run.testReturn,
        run.verdict,
        run.notes,
      );
    const id = Number(result.lastInsertRowid);
    logAudit(db, "testing", "Backtest run saved", `${run.name} · ${run.years}y · source: ${run.dataSource}.`);
    sendJson(res, 201, { testRun: mapTestRunRow(db.prepare("SELECT * FROM test_runs WHERE id = ?").get(id)) });
    return;
  }

  const testRunMatch = /^\/api\/test-runs\/(\d+)$/.exec(path);
  if (testRunMatch && method === "DELETE") {
    ensureUnlocked(db);
    const id = parseId(testRunMatch[1]);
    const existing = db.prepare("SELECT * FROM test_runs WHERE id = ?").get(id);
    if (!existing) throw Object.assign(new Error("Test run not found."), { status: 404 });
    db.prepare("DELETE FROM test_runs WHERE id = ?").run(id);
    logAudit(db, "testing", "Backtest run deleted", `#${id} ${existing.name} removed.`);
    sendJson(res, 200, { ok: true, id: String(id) });
    return;
  }

  /* ---------- Live read-only connectors (Upstox primary, Dhan backup) ---------- */

  if (path === "/api/connectors/status" && method === "GET") {
    const broker = db.prepare("SELECT primary_broker, backup_broker, read_only FROM broker_settings WHERE id = 1").get();
    sendJson(res, 200, {
      ...connectorStatus(process.env),
      primaryBroker: broker?.primary_broker ?? "upstox",
      backupBroker: broker?.backup_broker ?? "dhan",
      readOnly: Boolean(broker?.read_only ?? 1),
    });
    return;
  }

  if (path === "/api/connectors/oauth-url" && method === "GET") {
    const brokerId = url.searchParams.get("broker") ?? "upstox";
    if (brokerId !== "upstox") {
      throw new ValidationError(
        "Official OAuth redirect URL is only implemented for Upstox. For Dhan, generate an access token from the official Dhan web portal and enter it session-only; never share password, PIN or TOTP with this app.",
      );
    }
    const state = `tp_${Date.now().toString(36)}`;
    const authUrl = buildUpstoxOAuthUrl({
      clientId: process.env.UPSTOX_CLIENT_ID,
      redirectUri: process.env.UPSTOX_REDIRECT_URI,
      state,
    });
    sendJson(res, 200, { broker: "upstox", url: authUrl, state, readOnly: true });
    return;
  }

  if (path === "/api/connectors/quotes" && method === "POST") {
    const body = await readJsonBody(req);
    if (!Array.isArray(body.symbols) || !body.symbols.length) {
      throw new ValidationError("symbols must be a non-empty array.");
    }
    const broker = db.prepare("SELECT primary_broker, backup_broker FROM broker_settings WHERE id = 1").get();
    const tokens = {
      upstoxToken: String(req.headers["x-upstox-token"] || req.headers["x-broker-access-token"] || ""),
      dhanToken: String(req.headers["x-dhan-token"] || req.headers["x-broker-access-token"] || ""),
      dhanClientId: String(req.headers["x-dhan-client-id"] || req.headers["x-broker-client-id"] || ""),
    };
    try {
      const connectors = selectLiveConnectors({
        requested: body.broker,
        primary: broker?.primary_broker ?? "upstox",
        backup: broker?.backup_broker ?? "dhan",
      });
      const result = await fetchLiveQuotes({
        symbols: body.symbols,
        primary: connectors.primary,
        backup: connectors.backup,
        tokens,
        timeoutMs: 8000,
      });
      logAudit(
        db,
        "broker",
        "Live read-only quotes fetched",
        `Source ${result.source}${result.fallbackUsed ? " (backup fallback used)" : ""} · chosen ${connectors.primary} · ${result.data.length} instrument(s). Tokens not stored or logged.`,
      );
      sendJson(res, 200, result);
    } catch (error) {
      if (error instanceof ConnectorError) {
        sendJson(res, error.status || 502, { error: error.message, attempts: error.attempts ?? [] });
        return;
      }
      throw error;
    }
    return;
  }

  if (path === "/api/connectors/option-chain" && method === "POST") {
    const body = await readJsonBody(req);
    const broker = db.prepare("SELECT primary_broker, backup_broker FROM broker_settings WHERE id = 1").get();
    const tokens = {
      upstoxToken: String(req.headers["x-upstox-token"] || req.headers["x-broker-access-token"] || ""),
      dhanToken: String(req.headers["x-dhan-token"] || req.headers["x-broker-access-token"] || ""),
      dhanClientId: String(req.headers["x-dhan-client-id"] || req.headers["x-broker-client-id"] || ""),
    };
    try {
      const connectors = selectLiveConnectors({
        requested: body.broker,
        primary: broker?.primary_broker ?? "upstox",
        backup: broker?.backup_broker ?? "dhan",
      });
      const result = await fetchLiveOptionChain({
        symbol: body.symbol,
        expiry: body.expiry,
        primary: connectors.primary,
        backup: connectors.backup,
        tokens,
        timeoutMs: 8000,
      });
      logAudit(
        db,
        "broker",
        "Live read-only option chain fetched",
        `Source ${result.source}${result.fallbackUsed ? " (backup fallback used)" : ""} · chosen ${connectors.primary} · ${result.data.chain.length} strike(s). Tokens not stored or logged.`,
      );
      sendJson(res, 200, result);
    } catch (error) {
      if (error instanceof ConnectorError) {
        sendJson(res, error.status || 502, { error: error.message, attempts: error.attempts ?? [] });
        return;
      }
      throw error;
    }
    return;
  }

  /* ---------- Real Data Vault backtest ---------- */

  if (path === "/api/backtest/run" && method === "POST") {
    const body = await readJsonBody(req);
    const input = body !== null && typeof body === "object" ? body : {};
    try {
      const result = runRealBacktest(db, {
        instrument: String(input.instrument ?? "NIFTY"),
        strategyId: String(input.strategyId ?? "all"),
        years: Number(input.years ?? 5),
        startEquity: Number(input.startEquity ?? 1_000_000),
        brokeragePerTrade: Number(input.brokeragePerTrade ?? 50),
        slippageBps: Number(input.slippageBps ?? 5),
      });
      logAudit(
        db,
        "testing",
        result.realData ? "Real Data Vault backtest run" : "Backtest requested without vault data",
        `${result.instrument} · ${result.strategyId} · ${result.bars} session(s) · ${result.realData ? `source: ${result.dataSource}` : "no results generated"}.`,
      );
      sendJson(res, 200, result);
    } catch (error) {
      throw new ValidationError(error instanceof Error ? error.message : "Backtest failed.");
    }
    return;
  }

  /* ---------- AI provider proxy (keys session-only via X-Provider-Key) ---------- */

  if (path === "/api/ai/models" && method === "POST") {
    const body = await readJsonBody(req);
    const apiKey = req.headers["x-provider-key"] ? String(req.headers["x-provider-key"]) : "";
    try {
      const result = await fetchProviderModels({ baseUrl: body.baseUrl, apiKey, timeoutMs: 12000 });
      logAudit(db, "settings", "Provider /models fetched", `${result.count} model(s) discovered from ${body.baseUrl}. Key not stored or logged.`);
      sendJson(res, 200, result);
    } catch (error) {
      if (error instanceof AiProxyError) {
        sendJson(res, error.status || 502, { error: error.message });
        return;
      }
      throw error;
    }
    return;
  }

  if (path === "/api/ai/chat" && method === "POST") {
    const body = await readJsonBody(req);
    const apiKey = req.headers["x-provider-key"] ? String(req.headers["x-provider-key"]) : "";
    if (isKillSwitchActive(db)) {
      throw Object.assign(new Error("Kill switch is active. AI chat and agent actions are blocked."), { status: 423 });
    }
    try {
      const result = await chatWithFallback({
        baseUrl: body.baseUrl,
        apiKey,
        model: body.model,
        fallbackModels: Array.isArray(body.fallbackModels) ? body.fallbackModels : [],
        messages: body.messages,
        maxTokens: body.maxTokens,
        timeoutMs: 25000,
      });
      logAudit(
        db,
        "agent",
        "AI chat completion",
        `Model used: ${result.modelUsed}${result.attempts.length > 1 ? ` after ${result.attempts.length - 1} fallback attempt(s)` : ""}. Key not stored or logged.`,
      );
      sendJson(res, 200, result);
    } catch (error) {
      if (error instanceof AiProxyError) {
        sendJson(res, error.status || 502, { error: error.message, attempts: error.attempts ?? [] });
        return;
      }
      throw error;
    }
    return;
  }

  /* ---------- Data Vault status ---------- */

  if (path === "/api/vault/status" && method === "GET") {
    sendJson(res, 200, vaultStatus(db));
    return;
  }

  if (path === "/api/vault/fetch" && method === "POST") {
    ensureUnlocked(db);
    const request = normalizeVaultFetchRequest(await readJsonBody(req));
    if (pendingVaultFetches.has(request.date)) {
      throw Object.assign(new Error(`An NSE bhavcopy fetch for ${request.date} is already in progress.`), {
        status: 409,
      });
    }
    pendingVaultFetches.add(request.date);
    try {
      const results = [];
      for (const kind of request.kinds) {
        results.push(await fetchBhavcopyDate(db, { kind, tradeDate: request.date, force: request.force }));
      }
      const summary = {
        stored: results.filter((result) => result.status === "stored").length,
        skipped: results.filter((result) => result.status === "skipped").length,
        failed: results.filter((result) => result.status === "failed").length,
        rows: results.reduce((total, result) => total + (result.rows || 0), 0),
      };
      logAudit(
        db,
        "testing",
        summary.failed ? "NSE bhavcopy fetch had failures" : "NSE bhavcopy fetched",
        `${request.date} · ${request.kind} · stored ${summary.stored}, skipped ${summary.skipped}, failed ${summary.failed}, rows ${summary.rows}.`,
      );
      sendJson(res, 200, {
        date: request.date,
        kind: request.kind,
        results,
        ...summary,
        vault: vaultStatus(db),
      });
    } finally {
      pendingVaultFetches.delete(request.date);
    }
    return;
  }

  /* ---------- Audit log ---------- */

  if (path === "/api/audit-log" && method === "GET") {
    const category = url.searchParams.get("category");
    const q = (url.searchParams.get("q") ?? "").trim();
    const limit = clampLimit(url.searchParams.get("limit"), 100);
    const clauses = [];
    const params = [];
    if (category) {
      if (!AUDIT_CATEGORIES.includes(category)) throw new ValidationError("Invalid audit category.");
      clauses.push("category = ?");
      params.push(category);
    }
    if (q) {
      clauses.push("(action LIKE ? OR detail LIKE ? OR actor LIKE ?)");
      const like = `%${q.replace(/[%_]/g, "\\$&")}%`;
      params.push(like, like, like);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = db
      .prepare(`SELECT * FROM audit_log ${where} ORDER BY id DESC LIMIT ?`)
      .all(...params, limit);
    sendJson(res, 200, { entries: rows.map(mapAuditRow) });
    return;
  }

  sendJson(res, 404, { error: "Not found." });
}

/* ------------------------------------------------------------------ */
/* Static frontend (dist/)                                             */
/* ------------------------------------------------------------------ */

function tryServeStatic(req, res, url) {
  if ((req.method ?? "GET") !== "GET" && req.method !== "HEAD") return false;
  if (!existsSync(join(DIST_DIR, "index.html"))) return false;

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return false;
  }
  const relative = normalize(pathname === "/" ? "/index.html" : pathname).replace(/^([/\\])+/, "");
  const candidate = resolve(DIST_DIR, relative);
  const withinDist = candidate === DIST_DIR || candidate.startsWith(DIST_DIR + sep);
  let filePath = withinDist && existsSync(candidate) && statSync(candidate).isFile() ? candidate : join(DIST_DIR, "index.html");

  const ext = extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] ?? "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": contentType,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  if (req.method === "HEAD") {
    res.end();
    return true;
  }
  createReadStream(filePath).pipe(res);
  return true;
}

/* ------------------------------------------------------------------ */
/* Server factory                                                      */
/* ------------------------------------------------------------------ */

export function createAppServer({ db, staticDir = DIST_DIR } = {}) {
  if (!db) throw new Error("createAppServer requires a database handle.");
  const allowedOrigins = new Set(
    [
      process.env.APP_ORIGIN,
      process.env.NODE_ENV === "production" ? null : "http://localhost:5173",
      process.env.NODE_ENV === "production" ? null : "http://127.0.0.1:5173",
    ].filter(Boolean),
  );

  const server = createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, X-Broker-Access-Token, X-Broker-Client-Id, X-Upstox-Token, X-Dhan-Token, X-Dhan-Client-Id, X-Provider-Key",
      );
      res.setHeader("Access-Control-Max-Age", "600");
    }
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url ?? "/", "http://localhost");

    if (url.pathname.startsWith("/api/")) {
      try {
        await handleRequest(db, req, res, url);
      } catch (error) {
        const status = Number(error?.status) || (error instanceof ValidationError ? 400 : 500);
        const message =
          status >= 500 ? "Internal server error." : error instanceof Error ? error.message : "Request failed.";
        if (status >= 500) console.error("[api] error:", error instanceof Error ? error.message : String(error));
        if (!res.headersSent) sendJson(res, status, { error: message });
      }
      return;
    }

    if (!tryServeStatic(req, res, url)) {
      sendJson(res, 404, { error: "Not found. Run the Vite dev server for the UI or build dist/ first." });
    }
  });

  // Keep staticDir referenced for future custom builds.
  void staticDir;
  return server;
}

/* ------------------------------------------------------------------ */
/* Entrypoint                                                          */
/* ------------------------------------------------------------------ */

const isDirectRun = process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  const dbPath = process.env.DATABASE_PATH || DEFAULT_DB_PATH;
  const db = openDatabase(dbPath);
  migrate(db);

  const port = Number(process.env.PORT) || DEFAULT_PORT;
  const host = process.env.HOST || "127.0.0.1";
  const server = createAppServer({ db });

  server.listen(port, host, () => {
    console.log(`API server listening on http://${host}:${port} (db: ${dbPath})`);
    console.log("Paper trading only. Live orders locked. No API keys are accepted or stored by the server.");
  });

  const shutdown = () => {
    server.close(() => {
      try {
        db.close();
      } catch {
        // already closed
      }
      process.exit(0);
    });
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
