import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "./db.mjs";

test("migrations apply cleanly on a fresh database and are idempotent", () => {
  const db = new DatabaseSync(":memory:");
  const first = migrate(db);
  assert.ok(first.includes("0001_create_agent_settings.sql"));
  assert.ok(first.includes("0003_create_trade_logs.sql"));
  assert.ok(first.includes("0005_create_broker_settings.sql"));
  assert.ok(first.includes("0007_create_test_runs.sql"));
  assert.ok(first.includes("0008_extend_broker_settings.sql"));
  assert.deepEqual(migrate(db), []);

  const agent = db.prepare("SELECT * FROM agent_settings WHERE id = 1").get();
  assert.equal(agent.kill_switch, 0);
  assert.equal(agent.connections, "[]");

  const broker = db.prepare("SELECT * FROM broker_settings WHERE id = 1").get();
  assert.equal(broker.read_only, 1);
  assert.equal(broker.backup_broker, "dhan");
  assert.equal(broker.fetch_orders, 0);

  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all()
    .map((row) => row.name);
  for (const table of ["agent_settings", "trade_logs", "broker_settings", "test_runs", "audit_log"]) {
    assert.ok(tables.includes(table), `missing table ${table}`);
  }
  db.close();
});
