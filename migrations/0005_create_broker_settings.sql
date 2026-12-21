CREATE TABLE broker_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  primary_broker TEXT NOT NULL DEFAULT 'zerodha',
  read_only INTEGER NOT NULL DEFAULT 1,
  fetch_quotes INTEGER NOT NULL DEFAULT 1,
  fetch_option_chain INTEGER NOT NULL DEFAULT 1,
  fetch_holdings INTEGER NOT NULL DEFAULT 1,
  fetch_positions INTEGER NOT NULL DEFAULT 1,
  fetch_orders INTEGER NOT NULL DEFAULT 0
);
