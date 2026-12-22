import type { TradeLog } from "../types/trade";

export const CSV_COLUMNS: Array<{ header: string; value: (row: TradeLog) => string | number | undefined }> = [
  { header: "ID", value: (row) => row.id },
  { header: "Created At", value: (row) => row.createdAt },
  { header: "Source", value: (row) => row.source },
  { header: "Instrument", value: (row) => row.symbol },
  { header: "View/Setup", value: (row) => row.setup },
  { header: "Side", value: (row) => row.side },
  { header: "Timeframe", value: (row) => row.timeframe },
  { header: "Qty", value: (row) => row.qty },
  { header: "Entry", value: (row) => row.entry },
  { header: "SL", value: (row) => row.stopLoss },
  { header: "Tight SL", value: (row) => row.tightSl ?? "" },
  { header: "Trailing SL", value: (row) => row.trailingSl ?? "" },
  { header: "Target 1", value: (row) => row.target },
  { header: "Target 2", value: (row) => row.target2 ?? "" },
  { header: "Target 3", value: (row) => row.target3 ?? "" },
  { header: "R:R", value: (row) => row.rr ?? "" },
  { header: "Trigger", value: (row) => row.trigger ?? "" },
  { header: "Warning", value: (row) => row.warning ?? "" },
  { header: "Plan A", value: (row) => row.planA ?? "" },
  { header: "Plan B", value: (row) => row.planB ?? "" },
  { header: "If-Plan", value: (row) => row.ifPlan ?? "" },
  { header: "Takeaway", value: (row) => row.takeaway ?? "" },
  { header: "Logical Entry", value: (row) => row.logicalEntry ?? "" },
  { header: "Setup View", value: (row) => row.setupView },
  { header: "Logic", value: (row) => row.logic },
  { header: "Note", value: (row) => row.note },
  { header: "Status", value: (row) => row.status },
  { header: "Exit Price", value: (row) => row.exit ?? "" },
  { header: "Exit Reason", value: (row) => row.exitReason ?? "" },
  { header: "PnL", value: (row) => row.pnl ?? "" },
  { header: "Dedupe Key", value: (row) => row.dedupeKey ?? "" },
];

function csvCell(value: string | number | undefined): string {
  const text = value === undefined || value === null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function tradesToCsv(trades: TradeLog[]): string {
  const header = CSV_COLUMNS.map((column) => csvCell(column.header)).join(",");
  const lines = trades.map((trade) => CSV_COLUMNS.map((column) => csvCell(column.value(trade))).join(","));
  return [header, ...lines].join("\n");
}

