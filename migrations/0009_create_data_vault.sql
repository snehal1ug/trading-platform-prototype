CREATE TABLE IF NOT EXISTS vault_files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('cash', 'fno', 'corporate_actions', 'lot_sizes', 'expiry_calendar')),
  trade_date TEXT,
  filename TEXT NOT NULL,
  source TEXT NOT NULL,
  source_url TEXT NOT NULL DEFAULT '',
  downloaded_at TEXT NOT NULL,
  sha256 TEXT NOT NULL DEFAULT '',
  bytes INTEGER NOT NULL DEFAULT 0,
  rows_imported INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'stored' CHECK (status IN ('stored', 'failed')),
  error TEXT NOT NULL DEFAULT '',
  UNIQUE (kind, filename)
);

CREATE INDEX IF NOT EXISTS vault_files_kind_date ON vault_files (kind, trade_date);

CREATE TABLE IF NOT EXISTS eod_cash (
  trade_date TEXT NOT NULL,
  symbol TEXT NOT NULL,
  series TEXT NOT NULL DEFAULT 'EQ',
  open REAL NOT NULL DEFAULT 0,
  high REAL NOT NULL DEFAULT 0,
  low REAL NOT NULL DEFAULT 0,
  close REAL NOT NULL DEFAULT 0,
  prev_close REAL NOT NULL DEFAULT 0,
  volume REAL NOT NULL DEFAULT 0,
  value REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (trade_date, symbol, series)
);

CREATE INDEX IF NOT EXISTS eod_cash_symbol_date ON eod_cash (symbol, trade_date);

CREATE TABLE IF NOT EXISTS eod_fno (
  trade_date TEXT NOT NULL,
  instrument TEXT NOT NULL DEFAULT '',
  symbol TEXT NOT NULL,
  expiry_date TEXT NOT NULL DEFAULT '',
  strike REAL NOT NULL DEFAULT 0,
  option_type TEXT NOT NULL DEFAULT '',
  open REAL NOT NULL DEFAULT 0,
  high REAL NOT NULL DEFAULT 0,
  low REAL NOT NULL DEFAULT 0,
  close REAL NOT NULL DEFAULT 0,
  settle_price REAL NOT NULL DEFAULT 0,
  contracts REAL NOT NULL DEFAULT 0,
  value REAL NOT NULL DEFAULT 0,
  open_interest REAL NOT NULL DEFAULT 0,
  change_in_oi REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (trade_date, instrument, symbol, expiry_date, strike, option_type)
);

CREATE INDEX IF NOT EXISTS eod_fno_symbol_date ON eod_fno (symbol, trade_date);
CREATE INDEX IF NOT EXISTS eod_fno_expiry ON eod_fno (expiry_date);

CREATE TABLE IF NOT EXISTS corporate_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol TEXT NOT NULL,
  ex_date TEXT NOT NULL,
  action_type TEXT NOT NULL,
  ratio TEXT NOT NULL DEFAULT '',
  dividend_amount REAL NOT NULL DEFAULT 0,
  source_file_id INTEGER REFERENCES vault_files (id),
  UNIQUE (symbol, ex_date, action_type)
);

CREATE INDEX IF NOT EXISTS corporate_actions_ex_date ON corporate_actions (ex_date);

CREATE TABLE IF NOT EXISTS lot_sizes (
  symbol TEXT NOT NULL,
  effective_from TEXT NOT NULL,
  lot_size INTEGER NOT NULL,
  source_file_id INTEGER REFERENCES vault_files (id),
  PRIMARY KEY (symbol, effective_from)
);

CREATE TABLE IF NOT EXISTS expiry_calendar (
  symbol TEXT NOT NULL,
  expiry_date TEXT NOT NULL,
  exchange TEXT NOT NULL DEFAULT 'NSE',
  expiry_type TEXT NOT NULL DEFAULT 'monthly',
  source_file_id INTEGER REFERENCES vault_files (id),
  PRIMARY KEY (symbol, expiry_date)
);

CREATE INDEX IF NOT EXISTS expiry_calendar_date ON expiry_calendar (expiry_date);
