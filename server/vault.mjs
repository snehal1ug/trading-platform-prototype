/**
 * NSE bhavcopy Data Vault helpers: CSV parsing, NSE URL building, ZIP extraction
 * and database import. All imported files record source URL, download time,
 * sha256 and row counts in vault_files.
 */
import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";

/* ------------------------------------------------------------------ */
/* CSV parsing                                                         */
/* ------------------------------------------------------------------ */

export function parseCsv(text) {
  const clean = String(text ?? "").replace(/^\uFEFF/, "");
  const records = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const char = clean[i];
    if (inQuotes) {
      if (char === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && clean[i + 1] === "\n") i += 1;
      row.push(field);
      field = "";
      if (row.some((cell) => cell.trim() !== "")) records.push(row);
      row = [];
    } else {
      field += char;
    }
  }
  if (field.length || row.length) {
    row.push(field);
    if (row.some((cell) => cell.trim() !== "")) records.push(row);
  }
  if (!records.length) return { headers: [], rows: [] };

  const headers = records[0].map((cell) => cell.trim());
  const rows = records.slice(1).map((cells) => {
    const obj = {};
    headers.forEach((header, idx) => {
      obj[header] = (cells[idx] ?? "").trim();
    });
    return obj;
  });
  return { headers, rows };
}

function normalizeKey(key) {
  return String(key).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function hasField(row, name) {
  const target = normalizeKey(name);
  return Object.entries(row).some(([key, value]) => normalizeKey(key) === target && value !== "");
}

function rowLookup(row) {
  const map = new Map();
  for (const [key, value] of Object.entries(row)) {
    map.set(normalizeKey(key), value);
  }
  return (aliases) => {
    for (const alias of aliases) {
      const value = map.get(normalizeKey(alias));
      if (value !== undefined && value !== "") return value;
    }
    return "";
  };
}

function toNumber(value) {
  if (value === undefined || value === null || value === "") return 0;
  const num = Number(String(value).replace(/,/g, "").trim());
  return Number.isFinite(num) ? num : 0;
}

const MONTHS = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

/** Convert DD-Mon-YYYY, DD-MM-YYYY, DD/MM/YYYY or YYYY-MM-DD to ISO date (YYYY-MM-DD). */
export function toIsoDate(raw) {
  const value = String(raw ?? "").trim();
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);

  const dmy = /^(\d{1,2})[-/ ]([A-Za-z]{3}|\d{1,2})[-/ ](\d{2,4})$/.exec(value);
  if (dmy) {
    const day = dmy[1].padStart(2, "0");
    const monthToken = dmy[2].toLowerCase();
    const month = /^\d+$/.test(monthToken) ? monthToken.padStart(2, "0") : MONTHS[monthToken.slice(0, 3)];
    if (!month) return "";
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${year}-${month}-${day}`;
  }
  const compact = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (compact) return `${compact[1]}-${compact[2]}-${compact[3]}`;
  return "";
}

/* ------------------------------------------------------------------ */
/* NSE bhavcopy row parsers                                            */
/* ------------------------------------------------------------------ */

export function parseCashBhavcopy(csvText) {
  const { rows } = parseCsv(csvText);
  const out = [];
  for (const row of rows) {
    const get = rowLookup(row);
    const symbol = (get(["SYMBOL", "TckrSymb", "TCKRSYMB"]) || "").toUpperCase();
    const series = (get(["SERIES", "SctySrs", "SCTYSRS"]) || "EQ").toUpperCase();
    if (!symbol) continue;
    const close = toNumber(get(["CLOSE_PRICE", "ClsPric", "CLOSEPRICE", "LAST_PRICE", "LastPric"]));
    const prevClose = toNumber(get(["PREV_CLOSE", "PrvsClsgPric", "PREVCLOSE"]));
    const volume = toNumber(get(["TTL_TRD_QNTY", "TtlTradgVol", "TTLTRDQNTY"]));
    const rawValue = toNumber(get(["TtlTrfVal", "TURNOVER_LACS", "TTLTRFVAL"]));
    const isLacs = !hasField(row, "TtlTrfVal");
    out.push({
      symbol,
      series,
      open: toNumber(get(["OPEN_PRICE", "OpnPric", "OPENPRICE"])),
      high: toNumber(get(["HIGH_PRICE", "HghPric", "HIGHPRICE"])),
      low: toNumber(get(["LOW_PRICE", "LwPric", "LOWPRICE"])),
      close,
      prevClose,
      volume,
      value: isLacs ? rawValue * 100000 : rawValue,
    });
  }
  return out;
}

const UDIFF_INSTRUMENT_MAP = {
  IDF: "FUTIDX",
  STF: "FUTSTK",
  IDO: "OPTIDX",
  STO: "OPTSTK",
};

export function parseFnoBhavcopy(csvText) {
  const { rows } = parseCsv(csvText);
  const out = [];
  for (const row of rows) {
    const get = rowLookup(row);
    const symbol = (get(["SYMBOL", "TckrSymb", "TCKRSYMB"]) || "").toUpperCase();
    if (!symbol) continue;

    const rawInstrument = (get(["INSTRUMENT", "FinInstrmTp", "FININSTRMTP"]) || "").toUpperCase();
    const instrument = UDIFF_INSTRUMENT_MAP[rawInstrument] ?? rawInstrument;
    const isOption = instrument.includes("OPT") || rawInstrument === "IDO" || rawInstrument === "STO";
    const rawOptionType = (get(["OPTION_TYP", "OptnTp", "OPTNTYP"]) || "").toUpperCase();
    let optionType = "";
    if (isOption) {
      optionType = rawOptionType === "CE" || rawOptionType === "PE" ? rawOptionType : "";
      if (!optionType) continue;
    }

    const expiryDate = toIsoDate(get(["EXPIRY_DT", "XpryDt", "FininstrmActlXpryDt", "EXPIRYDT"]));
    if (!expiryDate) continue;
    const strike = toNumber(get(["STRIKE_PR", "StrkPric", "STRIKEPR"]));
    const rawValue = toNumber(get(["VAL_INLAKH", "TtlTrfVal", "VALINLAKH"]));
    const isLacs = !hasField(row, "TtlTrfVal");

    out.push({
      instrument,
      symbol,
      expiryDate,
      strike,
      optionType,
      open: toNumber(get(["OPEN", "OpnPric", "OPENPRICE"])),
      high: toNumber(get(["HIGH", "HghPric", "HIGHPRICE"])),
      low: toNumber(get(["LOW", "LwPric", "LOWPRICE"])),
      close: toNumber(get(["CLOSE", "ClsPric", "CLOSEPRICE"])),
      settlePrice: toNumber(get(["SETTLE_PR", "SttlmPric", "SETTLEPR"])),
      contracts: toNumber(get(["CONTRACTS", "TtlTradgVol"])),
      value: isLacs ? rawValue * 100000 : rawValue,
      openInterest: toNumber(get(["OPEN_INT", "OpnIntrst", "OPENINT"])),
      changeInOi: toNumber(get(["CHG_IN_OI", "ChngInOpnIntrst", "CHGINOI"])),
    });
  }
  return out;
}

export function parseCorporateActionsCsv(csvText) {
  const { rows } = parseCsv(csvText);
  return rows
    .map((row) => {
      const get = rowLookup(row);
      return {
        symbol: (get(["symbol", "ticker"]) || "").toUpperCase(),
        exDate: toIsoDate(get(["ex_date", "exdate", "date"])),
        actionType: get(["action_type", "type", "action"]) || "OTHER",
        ratio: get(["ratio"]) || "",
        dividendAmount: toNumber(get(["dividend_amount", "dividend"])),
      };
    })
    .filter((row) => row.symbol && row.exDate);
}

export function parseLotSizesCsv(csvText) {
  const { rows } = parseCsv(csvText);
  return rows
    .map((row) => {
      const get = rowLookup(row);
      return {
        symbol: (get(["symbol", "ticker"]) || "").toUpperCase(),
        effectiveFrom: toIsoDate(get(["effective_from", "effectivefrom", "date"])),
        lotSize: Math.round(toNumber(get(["lot_size", "lotsize", "lot"]))),
      };
    })
    .filter((row) => row.symbol && row.effectiveFrom && row.lotSize > 0);
}

export function parseExpiryCalendarCsv(csvText) {
  const { rows } = parseCsv(csvText);
  return rows
    .map((row) => {
      const get = rowLookup(row);
      return {
        exchange: (get(["exchange"]) || "NSE").toUpperCase(),
        symbol: (get(["symbol", "ticker"]) || "").toUpperCase(),
        expiryDate: toIsoDate(get(["expiry_date", "expirydate", "date"])),
        expiryType: (get(["expiry_type", "expirytype", "type"]) || "monthly").toLowerCase(),
      };
    })
    .filter((row) => row.symbol && row.expiryDate);
}

/* ------------------------------------------------------------------ */
/* Dates, URLs, filenames                                              */
/* ------------------------------------------------------------------ */

const OLD_MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

export function isValidIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isWeekend(isoDate) {
  const day = new Date(`${isoDate}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
}

export function eachWeekday(from, to) {
  const dates = [];
  const cursor = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  if (Number.isNaN(cursor.getTime()) || Number.isNaN(end.getTime()) || cursor > end) return dates;
  while (cursor <= end) {
    const iso = cursor.toISOString().slice(0, 10);
    if (!isWeekend(iso)) dates.push(iso);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

/**
 * NSE changed bhavcopy URLs/format around 2024-07-01.
 * Old: cmDDMMMYYYYbhav.csv.zip / foDDMMMYYYYbhav.csv.zip on archives.nseindia.com
 * New (UDiFF): BhavCopy_NSE_CM_0_0_0_YYYYMMDD_F_0000.csv.zip / FO on nsearchives.nseindia.com
 */
export function nseUrlsFor(kind, isoDate) {
  if (!isValidIsoDate(isoDate)) throw new Error(`Invalid ISO date: ${isoDate}`);
  const [year, month, day] = isoDate.split("-");
  const monthName = OLD_MONTHS[Number(month) - 1];
  const compact = isoDate.replace(/-/g, "");
  const useNew = isoDate >= "2024-07-01";

  if (kind === "cash") {
    if (useNew) {
      return [
        `https://nsearchives.nseindia.com/content/cm/BhavCopy_NSE_CM_0_0_0_${compact}_F_0000.csv.zip`,
      ];
    }
    const filename = `cm${day}${monthName}${year}bhav.csv.zip`;
    return [`https://archives.nseindia.com/content/historical/EQUITIES/${year}/${monthName}/${filename}`];
  }
  if (kind === "fno") {
    if (useNew) {
      return [
        `https://nsearchives.nseindia.com/content/fo/BhavCopy_NSE_FO_0_0_0_${compact}_F_0000.csv.zip`,
      ];
    }
    const filename = `fo${day}${monthName}${year}bhav.csv.zip`;
    return [`https://archives.nseindia.com/content/historical/DERIVATIVES/${year}/${monthName}/${filename}`];
  }
  throw new Error(`Unsupported bhavcopy kind: ${kind}`);
}

export function filenameFromUrl(url) {
  try {
    const pathname = new URL(url).pathname;
    return decodeURIComponent(pathname.split("/").filter(Boolean).pop() ?? "download.zip");
  } catch {
    return "download.zip";
  }
}

/** Extract entries from a ZIP buffer (supports stored and deflate methods). */
export function extractZipEntries(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("Not a valid ZIP archive (missing end-of-central-directory).");
  const totalEntries = buf.readUInt16LE(eocd + 10);
  let offset = buf.readUInt32LE(eocd + 16);
  const entries = new Map();

  for (let n = 0; n < totalEntries; n += 1) {
    if (buf.readUInt32LE(offset) !== 0x02014b50) throw new Error("Corrupt ZIP central directory.");
    const method = buf.readUInt16LE(offset + 10);
    const compressedSize = buf.readUInt32LE(offset + 20);
    const uncompressedSize = buf.readUInt32LE(offset + 24);
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const localOffset = buf.readUInt32LE(offset + 42);
    const name = buf.subarray(offset + 46, offset + 46 + nameLen).toString("utf8");
    offset += 46 + nameLen + extraLen + commentLen;

    if (buf.readUInt32LE(localOffset) !== 0x04034b50) throw new Error("Corrupt ZIP local header.");
    const localNameLen = buf.readUInt16LE(localOffset + 26);
    const localExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const compressed = buf.subarray(dataStart, dataStart + compressedSize);

    let data;
    if (method === 0) data = Buffer.from(compressed);
    else if (method === 8) data = inflateRawSync(compressed);
    else throw new Error(`Unsupported ZIP compression method ${method} for ${name}`);
    if (uncompressedSize !== 0 && data.length !== uncompressedSize) {
      // Some archives omit accurate uncompressed size; the inflated buffer is still valid.
    }
    entries.set(name, data);
  }
  return entries;
}

export function sha256Hex(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

/* ------------------------------------------------------------------ */
/* Database import                                                     */
/* ------------------------------------------------------------------ */

export function upsertVaultFile(db, meta) {
  db.prepare(
    `INSERT INTO vault_files (kind, trade_date, filename, source, source_url, downloaded_at, sha256, bytes, rows_imported, status, error)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (kind, filename) DO UPDATE SET
       trade_date = excluded.trade_date,
       source = excluded.source,
       source_url = excluded.source_url,
       downloaded_at = excluded.downloaded_at,
       sha256 = excluded.sha256,
       bytes = excluded.bytes,
       rows_imported = excluded.rows_imported,
       status = excluded.status,
       error = excluded.error`,
  ).run(
    meta.kind,
    meta.tradeDate ?? null,
    meta.filename,
    meta.source,
    meta.sourceUrl ?? "",
    meta.downloadedAt,
    meta.sha256 ?? "",
    meta.bytes ?? 0,
    meta.rowsImported ?? 0,
    meta.status ?? "stored",
    meta.error ?? "",
  );
  return db.prepare("SELECT id FROM vault_files WHERE kind = ? AND filename = ?").get(meta.kind, meta.filename).id;
}

export function importCashRows(db, { tradeDate, rows, fileMeta }) {
  db.exec("BEGIN");
  try {
    const fileId = upsertVaultFile(db, { ...fileMeta, kind: "cash", tradeDate, rowsImported: rows.length, status: "stored" });
    const stmt = db.prepare(
      `INSERT INTO eod_cash (trade_date, symbol, series, open, high, low, close, prev_close, volume, value)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (trade_date, symbol, series) DO UPDATE SET
         open = excluded.open, high = excluded.high, low = excluded.low, close = excluded.close,
         prev_close = excluded.prev_close, volume = excluded.volume, value = excluded.value`,
    );
    for (const row of rows) {
      stmt.run(
        tradeDate,
        row.symbol,
        row.series || "EQ",
        row.open,
        row.high,
        row.low,
        row.close,
        row.prevClose,
        row.volume,
        row.value,
      );
    }
    db.exec("COMMIT");
    return { fileId, rowsImported: rows.length };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function importFnoRows(db, { tradeDate, rows, fileMeta }) {
  db.exec("BEGIN");
  try {
    const fileId = upsertVaultFile(db, { ...fileMeta, kind: "fno", tradeDate, rowsImported: rows.length, status: "stored" });
    const stmt = db.prepare(
      `INSERT INTO eod_fno
        (trade_date, instrument, symbol, expiry_date, strike, option_type, open, high, low, close, settle_price, contracts, value, open_interest, change_in_oi)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (trade_date, instrument, symbol, expiry_date, strike, option_type) DO UPDATE SET
         open = excluded.open, high = excluded.high, low = excluded.low, close = excluded.close,
         settle_price = excluded.settle_price, contracts = excluded.contracts, value = excluded.value,
         open_interest = excluded.open_interest, change_in_oi = excluded.change_in_oi`,
    );
    for (const row of rows) {
      stmt.run(
        tradeDate,
        row.instrument || "",
        row.symbol,
        row.expiryDate,
        row.strike,
        row.optionType,
        row.open,
        row.high,
        row.low,
        row.close,
        row.settlePrice,
        row.contracts,
        row.value,
        row.openInterest,
        row.changeInOi,
      );
    }
    db.exec("COMMIT");
    return { fileId, rowsImported: rows.length };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function importCorporateActions(db, { rows, fileMeta }) {
  db.exec("BEGIN");
  try {
    const fileId = upsertVaultFile(db, {
      ...fileMeta,
      kind: "corporate_actions",
      rowsImported: rows.length,
      status: "stored",
    });
    const stmt = db.prepare(
      `INSERT INTO corporate_actions (symbol, ex_date, action_type, ratio, dividend_amount, source_file_id)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (symbol, ex_date, action_type) DO UPDATE SET
         ratio = excluded.ratio, dividend_amount = excluded.dividend_amount, source_file_id = excluded.source_file_id`,
    );
    for (const row of rows) {
      stmt.run(row.symbol, row.exDate, row.actionType, row.ratio, row.dividendAmount, fileId);
    }
    db.exec("COMMIT");
    return { fileId, rowsImported: rows.length };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function importLotSizes(db, { rows, fileMeta }) {
  db.exec("BEGIN");
  try {
    const fileId = upsertVaultFile(db, { ...fileMeta, kind: "lot_sizes", rowsImported: rows.length, status: "stored" });
    const stmt = db.prepare(
      `INSERT INTO lot_sizes (symbol, effective_from, lot_size, source_file_id)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (symbol, effective_from) DO UPDATE SET
         lot_size = excluded.lot_size, source_file_id = excluded.source_file_id`,
    );
    for (const row of rows) {
      stmt.run(row.symbol, row.effectiveFrom, row.lotSize, fileId);
    }
    db.exec("COMMIT");
    return { fileId, rowsImported: rows.length };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function importExpiryCalendar(db, { rows, fileMeta }) {
  db.exec("BEGIN");
  try {
    const fileId = upsertVaultFile(db, {
      ...fileMeta,
      kind: "expiry_calendar",
      rowsImported: rows.length,
      status: "stored",
    });
    const stmt = db.prepare(
      `INSERT INTO expiry_calendar (symbol, expiry_date, exchange, expiry_type, source_file_id)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (symbol, expiry_date) DO UPDATE SET
         exchange = excluded.exchange, expiry_type = excluded.expiry_type, source_file_id = excluded.source_file_id`,
    );
    for (const row of rows) {
      stmt.run(row.symbol, row.expiryDate, row.exchange, row.expiryType, fileId);
    }
    db.exec("COMMIT");
    return { fileId, rowsImported: rows.length };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function vaultStatus(db) {
  const count = (table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
  const files = db
    .prepare(
      "SELECT kind, trade_date AS tradeDate, filename, source, source_url AS sourceUrl, downloaded_at AS downloadedAt, bytes, rows_imported AS rowsImported, status, error FROM vault_files ORDER BY id DESC",
    )
    .all();
  const storedFiles = files.filter((file) => file.status === "stored");
  const failedFiles = files.filter((file) => file.status === "failed");
  const dateRange = db
    .prepare(
      "SELECT MIN(trade_date) AS fromDate, MAX(trade_date) AS toDate FROM vault_files WHERE status = 'stored' AND trade_date IS NOT NULL",
    )
    .get();
  const counts = {
    cash: count("eod_cash"),
    fno: count("eod_fno"),
    corporateActions: count("corporate_actions"),
    lotSizes: count("lot_sizes"),
    expiryCalendar: count("expiry_calendar"),
  };
  return {
    loaded: counts.cash > 0 || counts.fno > 0,
    realDataLoaded: counts.cash > 0 && counts.fno > 0,
    filesStored: storedFiles.length,
    filesFailed: failedFiles.length,
    filesTotal: files.length,
    files: files.slice(0, 100),
    dateRange,
    counts,
  };
}
