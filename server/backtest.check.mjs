import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "./db.mjs";
import { runRealBacktest, REAL_INSTRUMENTS, REAL_STRATEGIES } from "./backtest.mjs";

function seedIndexVault(db, sessions = 120) {
  const insertFut = db.prepare(
    `INSERT INTO eod_fno (trade_date, instrument, symbol, expiry_date, strike, option_type, open, high, low, close, settle_price, contracts, value, open_interest, change_in_oi)
     VALUES (?, 'FUTIDX', 'NIFTY', ?, 0, '', ?, ?, ?, ?, ?, 1000, 1000, 0, 0)`,
  );
  const insertOpt = db.prepare(
    `INSERT INTO eod_fno (trade_date, instrument, symbol, expiry_date, strike, option_type, open, high, low, close, settle_price, contracts, value, open_interest, change_in_oi)
     VALUES (?, 'OPTIDX', 'NIFTY', ?, ?, ?, ?, ?, ?, ?, ?, 1000, 1000, ?, 0)`,
  );
  let close = 22000;
  const start = new Date("2024-01-01T00:00:00Z");
  for (let i = 0; i < sessions; i += 1) {
    const date = new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10);
    const expiry = new Date(start.getTime() + (i + 7) * 86_400_000).toISOString().slice(0, 10);
    const drift = Math.sin(i / 5) * 60 + (i % 7 === 0 ? 35 : -12);
    const open = close;
    close = Math.max(1000, close + drift);
    const high = Math.max(open, close) + 1100;
    const low = Math.min(open, close) - 400;
    insertFut.run(date, expiry, open, high, low, close, close);
    const strike = Math.round(close / 50) * 50;
    for (const [offset, callOI, putOI] of [
      [-100, 100000, 400000],
      [0, 350000, 350000],
      [100, 500000, 100000],
    ]) {
      insertOpt.run(date, expiry, strike + offset, "CE", 80, 120, 40, 90, 90, callOI);
      insertOpt.run(date, expiry, strike + offset, "PE", 80, 120, 40, 90, 90, putOI);
    }
  }
}

test("real backtest refuses to fabricate results when vault is empty", () => {
  const db = new DatabaseSync(":memory:");
  migrate(db);
  const result = runRealBacktest(db, { instrument: "NIFTY", strategyId: "all", years: 5 });
  assert.equal(result.realData, false);
  assert.equal(result.results.length, 0);
  assert.match(result.message, /Data Vault/);
  db.close();
});

test("real backtest replays vault rows with costs, walk-forward split and leaderboard", () => {
  const db = new DatabaseSync(":memory:");
  migrate(db);
  seedIndexVault(db, 150);
  const result = runRealBacktest(db, {
    instrument: "NIFTY",
    strategyId: "all",
    years: 5,
    startEquity: 1_000_000,
    brokeragePerTrade: 50,
    slippageBps: 5,
  });
  assert.equal(result.realData, true);
  assert.equal(result.instrument, "NIFTY");
  assert.ok(result.bars >= 100, `expected >=100 bars, got ${result.bars}`);
  assert.ok(result.from < result.to);
  assert.ok(result.splitDate > result.from && result.splitDate <= result.to);
  assert.equal(result.results.length, REAL_STRATEGIES.length);
  assert.equal(result.leaderboard.length, REAL_STRATEGIES.length);
  assert.equal(result.leaderboard[0].rank, 1);
  assert.deepEqual(result.costs, { brokeragePerTrade: 50, slippageBps: 5 });

  for (const item of result.results) {
    assert.ok(item.metrics.trades > 0, `${item.strategyId} should produce trades`);
    assert.ok(item.metrics.totalCosts > 0, `${item.strategyId} should include costs`);
    assert.ok(item.equityCurve.length > 1);
    assert.ok(item.inSample.from <= item.inSample.to);
    assert.ok(item.outOfSample.from <= item.outOfSample.to);
    assert.equal(typeof item.proven, "boolean");
    assert.ok(item.assumptions.some((line) => line.includes("Walk-forward split")));
    assert.ok(item.assumptions.some((line) => line.includes("brokerage")));
    assert.ok(item.assumptions.some((line) => line.includes("Not financial advice")));
  }

  // Single strategy filter
  const single = runRealBacktest(db, { instrument: "NIFTY", strategyId: "orb-15m", years: 5 });
  assert.equal(single.results.length, 1);
  assert.equal(single.results[0].strategyId, "orb-15m");

  // Unknown instrument rejected
  assert.throws(() => runRealBacktest(db, { instrument: "DOGE" }), /instrument must be one of/);
  assert.deepEqual(REAL_INSTRUMENTS, ["NIFTY", "BANKNIFTY", "Full F&O"]);

  // All metrics stay finite and JSON-safe (no NaN/Infinity/null leaking to the UI)
  for (const item of result.results) {
    for (const [key, value] of Object.entries(item.metrics)) {
      assert.ok(Number.isFinite(value), `${item.strategyId}.${key} = ${value}`);
    }
    for (const point of item.equityCurve) {
      assert.ok(Number.isFinite(point.equity));
      assert.ok(Number.isFinite(point.drawdownPct));
    }
  }
  const serialized = JSON.stringify(result);
  assert.doesNotMatch(serialized, /NaN|Infinity|:null/);
  db.close();
});

test("real backtest validates options before touching the vault", () => {
  const db = new DatabaseSync(":memory:");
  migrate(db);
  const cases = [
    [{ years: 0 }, /years must be between 1 and 10/],
    [{ years: 11 }, /years must be between 1 and 10/],
    [{ years: 5.5 }, /years must be between 1 and 10/],
    [{ years: Number.NaN }, /years must be between 1 and 10/],
    [{ startEquity: 0 }, /startEquity must be at least 10000/],
    [{ startEquity: -5000 }, /startEquity must be at least 10000/],
    [{ startEquity: Number.NaN }, /startEquity must be at least 10000/],
    [{ brokeragePerTrade: -1 }, /brokeragePerTrade must be between 0 and 10000/],
    [{ brokeragePerTrade: 10001 }, /brokeragePerTrade must be between 0 and 10000/],
    [{ brokeragePerTrade: Number.NaN }, /brokeragePerTrade must be between 0 and 10000/],
    [{ slippageBps: -1 }, /slippageBps must be between 0 and 500/],
    [{ slippageBps: 501 }, /slippageBps must be between 0 and 500/],
    [{ strategyId: "bogus" }, /strategyId must be one of/],
    [{ instrument: "DOGE" }, /instrument must be one of/],
  ];
  for (const [patch, pattern] of cases) {
    assert.throws(() => runRealBacktest(db, { instrument: "NIFTY", strategyId: "all", years: 5, ...patch }), pattern);
  }
  db.close();
});

test("real backtest reports insufficient sessions without fabricating results", () => {
  const db = new DatabaseSync(":memory:");
  migrate(db);
  const insert = db.prepare(
    `INSERT INTO eod_fno (trade_date, instrument, symbol, expiry_date, strike, option_type, open, high, low, close, settle_price, contracts, value, open_interest, change_in_oi)
     VALUES (?, 'FUTIDX', 'NIFTY', ?, 0, '', ?, ?, ?, ?, ?, 0, 0, 0, 0)`,
  );
  const start = new Date("2024-01-01T00:00:00Z");
  for (let i = 0; i < 10; i += 1) {
    const date = new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10);
    insert.run(date, "2024-12-26", 22000 + i, 22100 + i, 21900 + i, 22050 + i, 22050 + i);
  }
  const result = runRealBacktest(db, { instrument: "NIFTY", years: 5 });
  assert.equal(result.realData, false);
  assert.equal(result.results.length, 0);
  assert.match(result.message, /At least 60 sessions/);
  db.close();
});

test("full F&O backtest aggregates stock futures when present", () => {
  const db = new DatabaseSync(":memory:");
  migrate(db);
  const insert = db.prepare(
    `INSERT INTO eod_fno (trade_date, instrument, symbol, expiry_date, strike, option_type, open, high, low, close, settle_price, contracts, value, open_interest, change_in_oi)
     VALUES (?, 'FUTSTK', ?, ?, 0, '', ?, ?, ?, ?, ?, 1000, 1000, 0, 0)`,
  );
  const start = new Date("2024-01-01T00:00:00Z");
  for (let i = 0; i < 100; i += 1) {
    const date = new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10);
    for (let s = 0; s < 25; s += 1) {
      const base = 100 + s * 10 + Math.sin(i / 6 + s) * 4 + i * 0.05;
      insert.run(date, `STK${s}`, "2024-12-26", base, base + 2, base - 2, base + 1, base + 1);
    }
  }
  const result = runRealBacktest(db, { instrument: "Full F&O", strategyId: "all", years: 5 });
  assert.equal(result.realData, true);
  assert.ok(result.bars >= 60);
  assert.ok(result.results.length === REAL_STRATEGIES.length);
  db.close();
});
