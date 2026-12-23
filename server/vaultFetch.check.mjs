import assert from "node:assert/strict";
import { request } from "node:http";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "./db.mjs";
import { createAppServer } from "./index.mjs";
import { vaultStatus } from "./vault.mjs";
import { fetchBhavcopyDate } from "./vaultFetch.mjs";

/** Build a minimal stored-method ZIP archive (no external zip binary required). */
function makeStoredZip(filename, contents) {
  const name = Buffer.from(filename, "utf8");
  const data = Buffer.from(contents, "utf8");
  const local = Buffer.alloc(30 + name.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0, 6);
  local.writeUInt16LE(0, 8);
  local.writeUInt16LE(0, 10);
  local.writeUInt16LE(0, 12);
  local.writeUInt32LE(0, 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(name.length, 26);
  local.writeUInt16LE(0, 28);
  name.copy(local, 30);

  const central = Buffer.alloc(46 + name.length);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0, 8);
  central.writeUInt16LE(0, 10);
  central.writeUInt16LE(0, 12);
  central.writeUInt16LE(0, 14);
  central.writeUInt32LE(0, 16);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt16LE(0, 30);
  central.writeUInt16LE(0, 32);
  central.writeUInt16LE(0, 34);
  central.writeUInt16LE(0, 36);
  central.writeUInt32LE(0, 38);
  central.writeUInt32LE(0, 42);
  name.copy(central, 46);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length, 12);
  eocd.writeUInt32LE(local.length + data.length, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([local, data, central, eocd]);
}

function bufferResponse(buffer, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? "OK" : "Not Found",
    arrayBuffer: async () => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
  };
}

const CASH_CSV = [
  "TradDt,BizDt,Sgmt,Src,FinInstrmTp,FinInstrmId,ISIN,TckrSymb,SctySrs,XpryDt,FininstrmActlXpryDt,StrkPric,OptnTp,FinInstrmNm,OpnPric,HghPric,LwPric,ClsPric,LastPric,PrvsClsgPric,UndrlygPric,SttlmPric,OpnIntrst,ChngInOpnIntrst,TtlTradgVol,TtlTrfVal,TtlNbOfTxsExctd",
  "2025-01-02,2025-01-02,CM,NSE,STK,1234,INE002A01018,RELIANCE,EQ,,,,,RELIANCE INDUSTRIES,1205,1220,1195,1212.5,1210,1200,,1212.5,,,5000000,600050000,40000",
].join("\n");

const FNO_CSV = [
  "TradDt,BizDt,Sgmt,Src,FinInstrmTp,FinInstrmId,ISIN,TckrSymb,SctySrs,XpryDt,FininstrmActlXpryDt,StrkPric,OptnTp,FinInstrmNm,OpnPric,HghPric,LwPric,ClsPric,LastPric,PrvsClsgPric,UndrlygPric,SttlmPric,OpnIntrst,ChngInOpnIntrst,TtlTradgVol,TtlTrfVal,TtlNbOfTxsExctd,NewBrdLotQty",
  "2025-01-02,2025-01-02,FO,NSE,IDO,1,,NIFTY,,2025-01-30,2025-01-30,23000,CE,NIFTY OPT,150,180,140,170,170,160,23050,172,500000,-10000,80000,200000,1234,75",
  "2025-01-02,2025-01-02,FO,NSE,IDF,2,,NIFTY,,2025-01-30,2025-01-30,0,,NIFTY FUT,23000,23100,22950,23050,23050,22950,,23055,200000,5000,100000,500000,999,75",
].join("\n");

const CASH_ZIP = makeStoredZip("BhavCopy_NSE_CM_0_0_0_20250102_F_0000.csv", CASH_CSV);
const FNO_ZIP = makeStoredZip("BhavCopy_NSE_FO_0_0_0_20250102_F_0000.csv", FNO_CSV);

test("fetchBhavcopyDate downloads, parses, stores provenance and skips stored files", async () => {
  const db = new DatabaseSync(":memory:");
  migrate(db);
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    return bufferResponse(url.includes("/fo/") ? FNO_ZIP : CASH_ZIP);
  };

  const cash = await fetchBhavcopyDate(db, {
    kind: "cash",
    tradeDate: "2025-01-02",
    fetchImpl,
  });
  assert.equal(cash.status, "stored");
  assert.equal(cash.rows, 1);
  assert.equal(cash.filename, "BhavCopy_NSE_CM_0_0_0_20250102_F_0000.csv.zip");
  assert.equal(
    cash.url,
    "https://nsearchives.nseindia.com/content/cm/BhavCopy_NSE_CM_0_0_0_20250102_F_0000.csv.zip",
  );

  const fno = await fetchBhavcopyDate(db, { kind: "fno", tradeDate: "2025-01-02", fetchImpl });
  assert.equal(fno.status, "stored");
  assert.equal(fno.rows, 2);
  assert.equal(calls.length, 2);

  const file = db.prepare("SELECT * FROM vault_files WHERE kind = 'fno'").get();
  assert.equal(file.source, "NSE archive");
  assert.equal(file.status, "stored");
  assert.equal(file.sha256.length, 64);
  assert.ok(file.bytes > 0);
  assert.equal(file.error, "");
  const fnoRow = db.prepare("SELECT * FROM eod_fno WHERE option_type = 'CE'").get();
  assert.equal(fnoRow.symbol, "NIFTY");
  assert.equal(fnoRow.strike, 23000);
  const cashRow = db.prepare("SELECT * FROM eod_cash WHERE symbol = 'RELIANCE'").get();
  assert.equal(cashRow.close, 1212.5);

  const status = vaultStatus(db);
  assert.equal(status.filesStored, 2);
  assert.equal(status.filesFailed, 0);
  assert.equal(status.filesTotal, 2);
  assert.equal(status.files[0].error, "");
  assert.equal(status.files[0].bytes > 0, true);
  assert.equal(status.realDataLoaded, true);

  const skipped = await fetchBhavcopyDate(db, { kind: "fno", tradeDate: "2025-01-02", fetchImpl });
  assert.equal(skipped.status, "skipped");
  assert.equal(calls.length, 2);

  const forced = await fetchBhavcopyDate(db, { kind: "fno", tradeDate: "2025-01-02", force: true, fetchImpl });
  assert.equal(forced.status, "stored");
  assert.equal(calls.length, 3);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM eod_fno").get().n, 2);
  assert.equal(vaultStatus(db).filesTotal, 2);
  db.close();
});

test("failed NSE downloads are recorded honestly and cleared on retry", async () => {
  const db = new DatabaseSync(":memory:");
  migrate(db);
  const failFetch = async () => bufferResponse(Buffer.from("not found"), 404);
  const failed = await fetchBhavcopyDate(db, { kind: "cash", tradeDate: "2025-01-03", fetchImpl: failFetch });
  assert.equal(failed.status, "failed");
  assert.equal(failed.rows, 0);
  assert.match(failed.error, /HTTP 404/);

  let status = vaultStatus(db);
  assert.equal(status.filesStored, 0);
  assert.equal(status.filesFailed, 1);
  assert.equal(status.files[0].status, "failed");
  assert.match(status.files[0].error, /HTTP 404/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM eod_cash").get().n, 0);

  const retry = await fetchBhavcopyDate(db, {
    kind: "cash",
    tradeDate: "2025-01-03",
    fetchImpl: async () => bufferResponse(CASH_ZIP),
  });
  assert.equal(retry.status, "stored");
  status = vaultStatus(db);
  assert.equal(status.filesStored, 1);
  assert.equal(status.filesFailed, 0);
  assert.equal(status.filesTotal, 1);
  assert.equal(status.files[0].status, "stored");
  assert.equal(status.files[0].error, "");
  db.close();
});

function postJson(port, path, body) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const req = request(
      {
        host: "127.0.0.1",
        port,
        path,
        method: "POST",
        headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) },
      },
      (res) => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          text += chunk;
        });
        res.on("end", () => {
          let parsed = {};
          try {
            parsed = text ? JSON.parse(text) : {};
          } catch {
            parsed = { raw: text };
          }
          resolve({ status: res.statusCode, body: parsed });
        });
      },
    );
    req.on("error", reject);
    req.end(payload);
  });
}

test("POST /api/vault/fetch validates, fetches both kinds, logs audit and guards concurrency", async () => {
  const db = new DatabaseSync(":memory:");
  migrate(db);
  const server = createAppServer({ db });
  const originalFetch = globalThis.fetch;
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  try {
    let calls = 0;
    globalThis.fetch = async (url) => {
      calls += 1;
      return bufferResponse(String(url).includes("/fo/") ? FNO_ZIP : CASH_ZIP);
    };

    const first = await postJson(port, "/api/vault/fetch", { date: "2025-01-02", kind: "both" });
    assert.equal(first.status, 200);
    assert.equal(first.body.date, "2025-01-02");
    assert.equal(first.body.kind, "both");
    assert.equal(first.body.stored, 2);
    assert.equal(first.body.skipped, 0);
    assert.equal(first.body.failed, 0);
    assert.equal(first.body.rows, 3);
    assert.equal(first.body.results.length, 2);
    assert.equal(first.body.vault.filesStored, 2);
    assert.equal(calls, 2);
    const audit = db.prepare("SELECT category, action, detail FROM audit_log ORDER BY id DESC").get();
    assert.equal(audit.category, "testing");
    assert.equal(audit.action, "NSE bhavcopy fetched");
    assert.match(audit.detail, /2025-01-02 · both · stored 2/);

    const repeat = await postJson(port, "/api/vault/fetch", { date: "2025-01-02", kind: "both" });
    assert.equal(repeat.status, 200);
    assert.equal(repeat.body.stored, 0);
    assert.equal(repeat.body.skipped, 2);
    assert.equal(calls, 2);

    const future = await postJson(port, "/api/vault/fetch", { date: "2999-01-01", kind: "fno" });
    assert.equal(future.status, 400);
    assert.match(future.body.error, /future/);

    const badKind = await postJson(port, "/api/vault/fetch", { date: "2025-01-02", kind: "all" });
    assert.equal(badKind.status, 400);
    assert.match(badKind.body.error, /fno, cash or both/);

    db.prepare("UPDATE agent_settings SET session_locked = 1 WHERE id = 1").run();
    const locked = await postJson(port, "/api/vault/fetch", { date: "2025-01-02", kind: "fno" });
    assert.equal(locked.status, 423);
    assert.match(locked.body.error, /Session is locked/);
    db.prepare("UPDATE agent_settings SET session_locked = 0 WHERE id = 1").run();

    let releaseFetch;
    let startedFetch;
    const fetchStarted = new Promise((resolve) => {
      startedFetch = resolve;
    });
    const gate = new Promise((resolve) => {
      releaseFetch = resolve;
    });
    globalThis.fetch = async (url) => {
      calls += 1;
      startedFetch();
      await gate;
      return bufferResponse(String(url).includes("/fo/") ? FNO_ZIP : CASH_ZIP);
    };
    const pending = postJson(port, "/api/vault/fetch", { date: "2025-01-03", kind: "fno" });
    await fetchStarted;
    const overlap = await postJson(port, "/api/vault/fetch", { date: "2025-01-03", kind: "cash" });
    assert.equal(overlap.status, 409);
    assert.match(overlap.body.error, /already in progress/);
    releaseFetch();
    const pendingResult = await pending;
    assert.equal(pendingResult.status, 200);
    assert.equal(pendingResult.body.stored, 1);
  } finally {
    globalThis.fetch = originalFetch;
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
});
