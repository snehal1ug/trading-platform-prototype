#!/usr/bin/env node
/**
 * NSE bhavcopy Data Vault ingestion CLI.
 *
 * Modes:
 *   1) Fetch from NSE archives:
 *      node scripts/vault-ingest.mjs --kind all --from 2021-01-01 --to 2026-12-31 --limit 50
 *      node scripts/vault-ingest.mjs --kind cash --date 2025-01-02
 *   2) Import a manually downloaded file (csv or csv.zip):
 *      node scripts/vault-ingest.mjs --kind cash --file ./cm02JAN2025bhav.csv.zip --trade-date 2025-01-02
 *      node scripts/vault-ingest.mjs --kind corporate_actions --file ./corporate_actions.csv
 *      node scripts/vault-ingest.mjs --kind lot_sizes --file ./lot_sizes.csv
 *      node scripts/vault-ingest.mjs --kind expiry_calendar --file ./expiry_calendar.csv
 *
 * Every stored file records source, source URL/path, download timestamp, sha256,
 * byte size and rows imported in vault_files. Failed fetches are logged with status 'failed'.
 * Nothing is fabricated: if NSE blocks a request, the date is reported as failed.
 */
import { readFileSync, statSync } from "node:fs";
import { basename, resolve } from "node:path";
import { DEFAULT_DB_PATH, migrate, openDatabase } from "../server/db.mjs";
import {
  extractZipEntries,
  filenameFromUrl,
  eachWeekday,
  importCashRows,
  importCorporateActions,
  importExpiryCalendar,
  importFnoRows,
  importLotSizes,
  isValidIsoDate,
  nseUrlsFor,
  parseCashBhavcopy,
  parseCorporateActionsCsv,
  parseExpiryCalendarCsv,
  parseFnoBhavcopy,
  parseLotSizesCsv,
  sha256Hex,
  toIsoDate,
  upsertVaultFile,
  vaultStatus,
} from "../server/vault.mjs";

const OLD_MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) args[key] = true;
      else {
        args[key] = next;
        i += 1;
      }
    } else {
      args._.push(token);
    }
  }
  return args;
}

function detectKindAndDate(filename) {
  const name = filename.toLowerCase();
  let kind = null;
  if (name.startsWith("cm") && name.includes("bhav")) kind = "cash";
  else if (name.startsWith("fo") && name.includes("bhav")) kind = "fno";
  else if (name.includes("bhavcopy_nse_cm_")) kind = "cash";
  else if (name.includes("bhavcopy_nse_fo_")) kind = "fno";

  let tradeDate = "";
  const compact = /(\d{4})(\d{2})(\d{2})/.exec(name);
  if (compact) {
    tradeDate = `${compact[1]}-${compact[2]}-${compact[3]}`;
  } else {
    const oldStyle = /(?:cm|fo)(\d{2})([a-z]{3})(\d{4})bhav/.exec(name);
    if (oldStyle) {
      const month = OLD_MONTHS.indexOf(oldStyle[2].toUpperCase());
      if (month >= 0) tradeDate = `${oldStyle[3]}-${String(month + 1).padStart(2, "0")}-${oldStyle[1]}`;
    }
  }
  return { kind, tradeDate };
}

function extractCsvFromBuffer(buffer, filename) {
  if (filename.toLowerCase().endsWith(".zip") || buffer[0] === 0x50) {
    const entries = extractZipEntries(buffer);
    const csvEntry = [...entries.entries()].find(([name]) => name.toLowerCase().endsWith(".csv"));
    if (!csvEntry) throw new Error("ZIP archive contains no CSV file.");
    return csvEntry[1].toString("utf8");
  }
  return buffer.toString("utf8");
}

function importParsed(db, kind, csvText, meta) {
  if (kind === "cash") {
    const rows = parseCashBhavcopy(csvText);
    return importCashRows(db, { tradeDate: meta.tradeDate, rows, fileMeta: meta });
  }
  if (kind === "fno") {
    const rows = parseFnoBhavcopy(csvText);
    return importFnoRows(db, { tradeDate: meta.tradeDate, rows, fileMeta: meta });
  }
  if (kind === "corporate_actions") {
    return importCorporateActions(db, { rows: parseCorporateActionsCsv(csvText), fileMeta: meta });
  }
  if (kind === "lot_sizes") {
    return importLotSizes(db, { rows: parseLotSizesCsv(csvText), fileMeta: meta });
  }
  if (kind === "expiry_calendar") {
    return importExpiryCalendar(db, { rows: parseExpiryCalendarCsv(csvText), fileMeta: meta });
  }
  throw new Error(`Unsupported kind: ${kind}`);
}

function importLocalFile(db, args) {
  if (!args.file || args.file === true) throw new Error("--file <path> is required for local import.");
  const filePath = resolve(process.cwd(), args.file);
  const filename = basename(filePath);
  const detected = detectKindAndDate(filename);
  const kind = args.kind && args.kind !== true && args.kind !== "all" ? args.kind : detected.kind;
  if (!kind) throw new Error("Could not detect --kind from filename; pass --kind cash|fno|corporate_actions|lot_sizes|expiry_calendar.");
  const tradeDate = args["trade-date"] && args["trade-date"] !== true ? args["trade-date"] : detected.tradeDate;
  if ((kind === "cash" || kind === "fno") && !isValidIsoDate(tradeDate)) {
    throw new Error("Trade date required for bhavcopy import. Pass --trade-date YYYY-MM-DD or use a dated filename.");
  }

  const buffer = readFileSync(filePath);
  const csvText = extractCsvFromBuffer(buffer, filename);
  const downloadedAt = new Date().toISOString();
  const meta = {
    kind,
    tradeDate: tradeDate || null,
    filename,
    source: args.source && args.source !== true ? args.source : "local-file (manual NSE download)",
    sourceUrl: filePath,
    downloadedAt,
    sha256: sha256Hex(buffer),
    bytes: statSync(filePath).size,
  };
  const result = importParsed(db, kind, csvText, meta);
  console.log(`Imported ${result.rowsImported} row(s) from ${filename} as ${kind}${tradeDate ? ` (${tradeDate})` : ""}.`);
  return result;
}

async function fetchBuffer(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36",
        Accept: "*/*",
        "Accept-Language": "en-US,en;q=0.9",
        Referer: "https://www.nseindia.com/",
      },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
    return Buffer.from(await response.arrayBuffer());
  } finally {
    clearTimeout(timer);
  }
}

async function fetchDate(db, kind, tradeDate, force) {
  const urls = nseUrlsFor(kind, tradeDate);
  const filename = filenameFromUrl(urls[0]);
  const existing = db.prepare("SELECT status FROM vault_files WHERE kind = ? AND filename = ?").get(kind, filename);
  if (existing?.status === "stored" && !force) {
    return { status: "skipped", rows: 0, filename };
  }

  let lastError = null;
  for (const url of urls) {
    try {
      const buffer = await fetchBuffer(url);
      const csvText = extractCsvFromBuffer(buffer, filename);
      const downloadedAt = new Date().toISOString();
      const meta = {
        kind,
        tradeDate,
        filename,
        source: "NSE archive",
        sourceUrl: url,
        downloadedAt,
        sha256: sha256Hex(buffer),
        bytes: buffer.length,
      };
      const result = importParsed(db, kind, csvText, meta);
      return { status: "stored", rows: result.rowsImported, filename, url };
    } catch (error) {
      lastError = error;
    }
  }

  const message = lastError instanceof Error ? lastError.message : String(lastError);
  upsertVaultFile(db, {
    kind,
    tradeDate,
    filename,
    source: "NSE archive",
    sourceUrl: urls[0],
    downloadedAt: new Date().toISOString(),
    sha256: "",
    bytes: 0,
    rowsImported: 0,
    status: "failed",
    error: message.slice(0, 300),
  });
  return { status: "failed", rows: 0, filename, error: message };
}

async function fetchRange(db, args) {
  const kindArg = args.kind && args.kind !== true ? args.kind : "all";
  const kinds = kindArg === "all" ? ["cash", "fno"] : [kindArg];
  for (const kind of kinds) {
    if (kind !== "cash" && kind !== "fno") throw new Error("Fetch mode supports --kind cash, fno or all.");
  }

  let dates = [];
  if (args.date && args.date !== true) {
    if (!isValidIsoDate(args.date)) throw new Error("--date must be YYYY-MM-DD.");
    dates = [args.date];
  } else {
    const from = args.from && args.from !== true ? args.from : "2021-01-01";
    const to = args.to && args.to !== true ? args.to : new Date().toISOString().slice(0, 10);
    if (!isValidIsoDate(from) || !isValidIsoDate(to)) throw new Error("--from and --to must be YYYY-MM-DD.");
    dates = eachWeekday(from, to);
  }

  const limit = args.limit !== undefined && args.limit !== true ? Math.max(1, Number(args.limit) || 1) : Infinity;
  const force = Boolean(args.force);
  const summary = { stored: 0, skipped: 0, failed: 0, rows: 0 };
  let attempted = 0;

  outer: for (const tradeDate of dates) {
    for (const kind of kinds) {
      if (attempted >= limit) break outer;
      const result = await fetchDate(db, kind, tradeDate, force);
      attempted += 1;
      if (result.status === "stored") {
        summary.stored += 1;
        summary.rows += result.rows;
        console.log(`✓ ${tradeDate} ${kind}: ${result.rows} rows ← ${result.url}`);
      } else if (result.status === "skipped") {
        summary.skipped += 1;
      } else {
        summary.failed += 1;
        console.log(`✗ ${tradeDate} ${kind}: ${result.error}`);
      }
    }
  }
  console.log(
    `Fetch summary: ${summary.stored} stored (${summary.rows} rows), ${summary.skipped} skipped, ${summary.failed} failed.`,
  );
  if (summary.failed > 0 && summary.stored === 0) process.exitCode = 1;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dbPath = args.db && args.db !== true ? args.db : process.env.DATABASE_PATH || DEFAULT_DB_PATH;
  const db = openDatabase(dbPath);
  migrate(db);

  try {
    if (args.file) {
      importLocalFile(db, args);
    } else if (args.status) {
      console.log(JSON.stringify(vaultStatus(db), null, 2));
    } else {
      await fetchRange(db, args);
    }
    if (!args.status) {
      const status = vaultStatus(db);
      console.log(
        `Vault: ${status.filesStored} file(s) stored · cash ${status.counts.cash} rows · F&O ${status.counts.fno} rows · corporate actions ${status.counts.corporateActions} · lot sizes ${status.counts.lotSizes} · expiries ${status.counts.expiryCalendar}.`,
      );
    }
  } finally {
    db.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
