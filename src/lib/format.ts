const INR = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const INR_WHOLE = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 0,
});

export function formatINR(value: number): string {
  return INR.format(Number.isFinite(value) ? value : 0);
}

export function formatWhole(value: number): string {
  return INR_WHOLE.format(Number.isFinite(value) ? value : 0);
}

/** Indian compact notation for OI: 12,50,000 -> 12.50L, 1,20,00,000 -> 1.20Cr */
export function formatCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_00_00_000) return `${sign}${(abs / 1_00_00_000).toFixed(2)}Cr`;
  if (abs >= 1_00_000) return `${sign}${(abs / 1_00_000).toFixed(2)}L`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${Math.round(abs)}`;
}

export function formatSignedPct(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "0.00%";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(digits)}%`;
}
