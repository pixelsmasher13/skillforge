import os from "node:os";
import path from "node:path";
import fs from "fs-extra";
import Database from "better-sqlite3";

/** Type alias for a better-sqlite3 database handle. */
export type DB = Database.Database;

/** Directory holding skillforge's persistent state. */
const DATA_DIR = path.join(os.homedir(), ".skillforge");

/** Absolute path to the memory database file. */
export const DB_PATH = path.join(DATA_DIR, "memory.db");

let instance: DB | null = null;

/** Create the schema (tables + indices) if it does not already exist. */
function initSchema(db: DB): void {
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS memories (
      id INTEGER PRIMARY KEY,
      skill TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      tags TEXT,
      created_at INTEGER,
      updated_at INTEGER,
      UNIQUE(skill, key)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY,
      skill TEXT,
      started_at INTEGER,
      ended_at INTEGER,
      summary TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_memories_skill ON memories(skill);
    CREATE INDEX IF NOT EXISTS idx_memories_key ON memories(key);
    CREATE INDEX IF NOT EXISTS idx_memories_tags ON memories(tags);
    CREATE INDEX IF NOT EXISTS idx_sessions_skill ON sessions(skill);
  `);
}

/**
 * Get the shared SQLite database singleton, creating the data directory,
 * database file, and schema on first use.
 *
 * @returns The initialized database handle.
 */
export function getDb(): DB {
  if (instance) return instance;
  fs.ensureDirSync(DATA_DIR);
  const db = new Database(DB_PATH);
  initSchema(db);
  instance = db;
  return db;
}

/**
 * Close the database singleton, if open. Primarily useful for tests and clean
 * process shutdown.
 */
export function closeDb(): void {
  if (instance) {
    instance.close();
    instance = null;
  }
}
