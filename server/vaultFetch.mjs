/**
 * NSE bhavcopy fetch + import shared by the CLI and POST /api/vault/fetch.
 *
 * Fetching is strict: URLs come only from nseUrlsFor(kind, validatedDate) and
 * failures are recorded in vault_files with status 'failed'. No rows are ever
 * fabricated when NSE returns 404/403 or the network is unavailable.
 */
import {
  extractZipEntries,
  filenameFromUrl,
  importCashRows,
  importFnoRows,
  isValidIsoDate,
  nseUrlsFor,
  parseCashBhavcopy,
  parseFnoBhavcopy,
  sha256Hex,
  upsertVaultFile,
} from "./vault.mjs";
import { ValidationError } from "./validation.mjs";

export const FETCHABLE_KINDS = ["fno", "cash"];
export const VAULT_FETCH_KINDS = ["fno", "cash", "both"];

const IST_DATE = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** YYYY-MM-DD for the current calendar day in India (IST), independent of server TZ. */
export function todayInIndia(now = new Date()) {
  const parts = Object.fromEntries(IST_DATE.formatToParts(now).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * Validate a fetch request from the UI/API. Dates default to today IST, and
 * future dates are rejected because NSE only publishes bhavcopy after close.
 */
export function normalizeVaultFetchRequest(input, { now = new Date() } = {}) {
  const body = input !== null && typeof input === "object" && !Array.isArray(input) ? input : {};
  const today = todayInIndia(now);

  const kind = body.kind === undefined || body.kind === null ? "fno" : String(body.kind).trim();
  if (!VAULT_FETCH_KINDS.includes(kind)) {
    throw new ValidationError("kind must be fno, cash or both.");
  }

  const date = body.date === undefined || body.date === null ? today : String(body.date).trim();
  if (!date) throw new ValidationError("date is required (YYYY-MM-DD).");
  if (!isValidIsoDate(date)) {
    throw new ValidationError("date must be a valid calendar date in YYYY-MM-DD format.");
  }
  if (date > today) {
    throw new ValidationError(`date cannot be in the future (today in India is ${today}).`);
  }

  return {
    date,
    kind,
    kinds: kind === "both" ? ["fno", "cash"] : [kind],
    force: body.force === true,
  };
}

export function extractCsvFromBuffer(buffer, filename) {
  if (filename.toLowerCase().endsWith(".zip") || buffer[0] === 0x50) {
    const entries = extractZipEntries(buffer);
    const csvEntry = [...entries.entries()].find(([name]) => name.toLowerCase().endsWith(".csv"));
    if (!csvEntry) throw new Error("ZIP archive contains no CSV file.");
    return csvEntry[1].toString("utf8");
  }
  return buffer.toString("utf8");
}

async function fetchBuffer(url, { fetchImpl = fetch, timeoutMs = 20000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36",
        Accept: "*/*",
        "Accept-Language": "en-US,en;q=0.9",
        Referer: "https://www.nseindia.com/",
      },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ""}`);
    }
    return Buffer.from(await response.arrayBuffer());
  } finally {
    clearTimeout(timer);
  }
}

function importBhavcopy(db, kind, csvText, meta) {
  if (kind === "cash") {
    return importCashRows(db, { tradeDate: meta.tradeDate, rows: parseCashBhavcopy(csvText), fileMeta: meta });
  }
  if (kind === "fno") {
    return importFnoRows(db, { tradeDate: meta.tradeDate, rows: parseFnoBhavcopy(csvText), fileMeta: meta });
  }
  throw new ValidationError(`Unsupported fetch kind: ${kind}`);
}

/**
 * Fetch one NSE bhavcopy file (cash or fno) for one date and import it.
 * Already-stored files are skipped unless force is true; failed attempts are
 * recorded and retried on the next call.
 */
export async function fetchBhavcopyDate(
  db,
  { kind, tradeDate, force = false, fetchImpl = fetch, timeoutMs = 20000 } = {},
) {
  if (!FETCHABLE_KINDS.includes(kind)) {
    throw new ValidationError("kind must be fno or cash.");
  }
  if (!isValidIsoDate(tradeDate)) {
    throw new ValidationError("tradeDate must be a valid calendar date in YYYY-MM-DD format.");
  }

  const urls = nseUrlsFor(kind, tradeDate);
  const filename = filenameFromUrl(urls[0]);
  const existing = db.prepare("SELECT status FROM vault_files WHERE kind = ? AND filename = ?").get(kind, filename);
  if (existing?.status === "stored" && !force) {
    return { kind, tradeDate, status: "skipped", rows: 0, filename };
  }

  let lastError = null;
  for (const url of urls) {
    try {
      const buffer = await fetchBuffer(url, { fetchImpl, timeoutMs });
      const csvText = extractCsvFromBuffer(buffer, filename);
      const meta = {
        kind,
        tradeDate,
        filename,
        source: "NSE archive",
        sourceUrl: url,
        downloadedAt: new Date().toISOString(),
        sha256: sha256Hex(buffer),
        bytes: buffer.length,
      };
      const result = importBhavcopy(db, kind, csvText, meta);
      return { kind, tradeDate, status: "stored", rows: result.rowsImported, filename, url };
    } catch (error) {
      lastError = error;
    }
  }

  const error = (lastError instanceof Error ? lastError.message : String(lastError)).slice(0, 300);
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
    error,
  });
  return { kind, tradeDate, status: "failed", rows: 0, filename, error };
}
