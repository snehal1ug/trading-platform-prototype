import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "./db.mjs";
import {
  importCashRows,
  importFnoRows,
  parseCashBhavcopy,
  parseFnoBhavcopy,
  sha256Hex,
  vaultStatus,
} from "./vault.mjs";

test("vault imports bhavcopy rows and records source metadata", () => {
  const db = new DatabaseSync(":memory:");
  migrate(db);
  const cashCsv = "SYMBOL,SERIES,PREV_CLOSE,OPEN_PRICE,HIGH_PRICE,LOW_PRICE,CLOSE_PRICE,TTL_TRD_QNTY,TURNOVER_LACS\nINFY,EQ,1500,1505,1520,1495,1510,1000000,500.25\n";
  const fnoCsv = "INSTRUMENT,SYMBOL,EXPIRY_DT,STRIKE_PR,OPTION_TYP,OPEN,HIGH,LOW,CLOSE,SETTLE_PR,CONTRACTS,VAL_INLAKH,OPEN_INT,CHG_IN_OI\nOPTIDX,NIFTY,30-Jan-2025,23000,CE,150,180,140,170,172,80000,200000,500000,-10000\n";
  const meta = {
    source: "test",
    sourceUrl: "https://example.test/sample.zip",
    downloadedAt: "2025-01-02T12:00:00.000Z",
    filename: "sample.csv.zip",
    sha256: sha256Hex(Buffer.from("sample")),
    bytes: 123,
  };
  const cash = importCashRows(db, { tradeDate: "2025-01-02", rows: parseCashBhavcopy(cashCsv), fileMeta: meta });
  assert.equal(cash.rowsImported, 1);
  const fno = importFnoRows(db, { tradeDate: "2025-01-02", rows: parseFnoBhavcopy(fnoCsv), fileMeta: meta });
  assert.equal(fno.rowsImported, 1);

  const status = vaultStatus(db);
  assert.equal(status.loaded, true);
  assert.equal(status.realDataLoaded, true);
  assert.equal(status.counts.cash, 1);
  assert.equal(status.counts.fno, 1);
  assert.equal(status.filesStored, 2);
  assert.equal(status.files[0].source, "test");
  assert.equal(status.files[0].downloadedAt, "2025-01-02T12:00:00.000Z");

  const stored = db.prepare("SELECT * FROM vault_files WHERE kind = 'fno'").get();
  assert.equal(stored.source_url, "https://example.test/sample.zip");
  assert.equal(stored.rows_imported, 1);
  db.close();
});

test("CLI imports a local zipped cash bhavcopy with provenance", () => {
  const dir = mkdtempSync(join(tmpdir(), "vault-check-"));
  try {
    const csvPath = join(dir, "cm02JAN2025bhav.csv");
    const zipPath = `${csvPath}.zip`;
    const dbPath = join(dir, "vault.db");
    writeFileSync(
      csvPath,
      "SYMBOL,SERIES,PREV_CLOSE,OPEN_PRICE,HIGH_PRICE,LOW_PRICE,CLOSE_PRICE,TTL_TRD_QNTY,TURNOVER_LACS\nTCS,EQ,4000,4010,4050,3990,4040,500000,900.5\n",
    );
    execFileSync("zip", ["-q", zipPath, csvPath]);
    execFileSync("node", ["scripts/vault-ingest.mjs", "--kind", "cash", "--file", zipPath, "--db", dbPath], {
      cwd: process.cwd(),
      stdio: "pipe",
    });
    const db = new DatabaseSync(dbPath);
    const row = db.prepare("SELECT * FROM eod_cash WHERE symbol = 'TCS'").get();
    assert.equal(row.trade_date, "2025-01-02");
    assert.equal(row.close, 4040);
    const file = db.prepare("SELECT * FROM vault_files WHERE kind = 'cash'").get();
    assert.equal(file.filename, "cm02JAN2025bhav.csv.zip");
    assert.equal(file.trade_date, "2025-01-02");
    assert.equal(file.source, "local-file (manual NSE download)");
    assert.equal(file.rows_imported, 1);
    assert.equal(file.sha256.length, 64);
    assert.ok(file.downloaded_at);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
