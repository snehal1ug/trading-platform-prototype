#!/usr/bin/env node
import { DEFAULT_DB_PATH, migrate, openDatabase } from "./db.mjs";

const dbPath = process.env.DATABASE_PATH || DEFAULT_DB_PATH;
const db = openDatabase(dbPath);

try {
  const applied = migrate(db);
  if (applied.length) {
    console.log(`Applied ${applied.length} migration(s) to ${dbPath}:`);
    for (const filename of applied) console.log(`  - ${filename}`);
  } else {
    console.log(`Database is up to date at ${dbPath} (0 pending migrations).`);
  }
} finally {
  db.close();
}
