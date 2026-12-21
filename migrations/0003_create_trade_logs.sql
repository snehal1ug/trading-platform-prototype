CREATE TABLE trade_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL CHECK (source IN ('AI', 'Manual')),
  symbol TEXT NOT NULL,
  timeframe TEXT NOT NULL,
  side TEXT NOT NULL,
  qty REAL NOT NULL DEFAULT 0,
  entry_price REAL NOT NULL DEFAULT 0,
  exit_price REAL,
  stop_loss REAL,
  trailing_sl REAL,
  take_profit REAL,
  setup_name TEXT NOT NULL DEFAULT '',
  setup_view TEXT NOT NULL DEFAULT '',
  logic TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  pnl REAL,
  dedupe_key TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX trade_logs_created_at ON trade_logs (created_at);
CREATE INDEX trade_logs_source ON trade_logs (source);
