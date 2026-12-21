import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const DEFAULT_DB_PATH = resolve(process.cwd(), "data", "trading-platform.db");
export const DEFAULT_MIGRATIONS_DIR = resolve(process.cwd(), "migrations");

export function openDatabase(dbPath = process.env.DATABASE_PATH || DEFAULT_DB_PATH) {
  if (dbPath !== ":memory:") {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  return db;
}

/**
 * Apply pending *.sql migrations in filename order. Each migration runs once
 * and is recorded in schema_migrations. Safe to call repeatedly.
 */
export function migrate(db, migrationsDir = DEFAULT_MIGRATIONS_DIR) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
    );
  `);

  const applied = new Set(
    db
      .prepare("SELECT filename FROM schema_migrations")
      .all()
      .map((row) => row.filename),
  );

  const files = readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort();

  const newlyApplied = [];
  for (const filename of files) {
    if (applied.has(filename)) continue;
    const sql = readFileSync(join(migrationsDir, filename), "utf8");
    db.exec("BEGIN");
    try {
      db.exec(sql);
      db.prepare("INSERT INTO schema_migrations (filename) VALUES (?)").run(filename);
      db.exec("COMMIT");
      newlyApplied.push(filename);
    } catch (error) {
      db.exec("ROLLBACK");
      throw new Error(`Migration ${filename} failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return newlyApplied;
}
