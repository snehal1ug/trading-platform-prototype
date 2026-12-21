ALTER TABLE broker_settings ADD COLUMN backup_broker TEXT NOT NULL DEFAULT 'dhan';
ALTER TABLE broker_settings ADD COLUMN connected_brokers TEXT NOT NULL DEFAULT '[]';

INSERT OR IGNORE INTO broker_settings (id) VALUES (1);
