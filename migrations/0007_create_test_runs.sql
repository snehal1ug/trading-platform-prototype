CREATE TABLE test_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  instrument TEXT NOT NULL,
  strategy TEXT NOT NULL,
  data_source TEXT NOT NULL,
  years REAL NOT NULL DEFAULT 5,
  params TEXT NOT NULL DEFAULT '',
  trades INTEGER NOT NULL DEFAULT 0,
  win_rate REAL NOT NULL DEFAULT 0,
  net_return REAL NOT NULL DEFAULT 0,
  cagr REAL NOT NULL DEFAULT 0,
  max_dd REAL NOT NULL DEFAULT 0,
  profit_factor REAL NOT NULL DEFAULT 0,
  sharpe REAL NOT NULL DEFAULT 0,
  test_return REAL NOT NULL DEFAULT 0,
  verdict TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX test_runs_created_at ON test_runs (created_at);
