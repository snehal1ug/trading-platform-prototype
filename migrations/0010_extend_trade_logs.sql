-- Extend trade_logs with the full Paper Trading / Trade Log field set.
-- Additive only: existing columns and rows remain valid.
ALTER TABLE trade_logs ADD COLUMN target2 REAL;
ALTER TABLE trade_logs ADD COLUMN target3 REAL;
ALTER TABLE trade_logs ADD COLUMN trigger TEXT NOT NULL DEFAULT '';
ALTER TABLE trade_logs ADD COLUMN warning TEXT NOT NULL DEFAULT '';
ALTER TABLE trade_logs ADD COLUMN plan_a TEXT NOT NULL DEFAULT '';
ALTER TABLE trade_logs ADD COLUMN plan_b TEXT NOT NULL DEFAULT '';
ALTER TABLE trade_logs ADD COLUMN if_plan TEXT NOT NULL DEFAULT '';
ALTER TABLE trade_logs ADD COLUMN takeaway TEXT NOT NULL DEFAULT '';
ALTER TABLE trade_logs ADD COLUMN logical_entry TEXT NOT NULL DEFAULT '';
ALTER TABLE trade_logs ADD COLUMN tight_sl REAL;
ALTER TABLE trade_logs ADD COLUMN exit_reason TEXT NOT NULL DEFAULT '';
ALTER TABLE trade_logs ADD COLUMN rr REAL;
