/**
 * Client-side validation + IST calendar helpers for the Data Vault NSE fetch
 * screen. Mirrors the server's normalizeVaultFetchRequest so invalid dates
 * never hit the API and errors are shown inline.
 */

export type VaultFetchKind = "fno" | "cash" | "both";

export interface VaultFetchFieldErrors {
  date?: string;
  kind?: string;
}

export interface VaultFetchFormValues {
  date: string;
  kind: VaultFetchKind;
}

export const VAULT_FETCH_KIND_OPTIONS: Array<{ id: VaultFetchKind; label: string }> = [
  { id: "both", label: "F&O + Cash bhavcopy (both)" },
  { id: "fno", label: "F&O bhavcopy (UDiFF FO)" },
  { id: "cash", label: "Cash equity bhavcopy (UDiFF CM)" },
];

const IST_DATE = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** YYYY-MM-DD for the current calendar day in India (IST). */
export function todayInIndia(now = new Date()): string {
  const parts = Object.fromEntries(IST_DATE.formatToParts(now).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isWeekendIsoDate(value: string): boolean {
  if (!isValidIsoDate(value)) return false;
  const day = new Date(`${value}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
}

export function validateVaultFetchInput(
  input: { date: string; kind: string },
  options: { now?: Date } = {},
): { values?: VaultFetchFormValues; errors: VaultFetchFieldErrors } {
  const errors: VaultFetchFieldErrors = {};
  const today = todayInIndia(options.now ?? new Date());
  const date = String(input.date ?? "").trim();
  const kind = String(input.kind ?? "").trim();

  if (!date) {
    errors.date = "Choose a trade date (YYYY-MM-DD).";
  } else if (!isValidIsoDate(date)) {
    errors.date = "Enter a valid calendar date in YYYY-MM-DD format.";
  } else if (date > today) {
    errors.date = `Date cannot be in the future (today in India is ${today}).`;
  }

  if (kind !== "fno" && kind !== "cash" && kind !== "both") {
    errors.kind = "Choose F&O, Cash or Both.";
  }

  if (Object.keys(errors).length) return { errors };
  return { values: { date, kind: kind as VaultFetchKind }, errors };
}
