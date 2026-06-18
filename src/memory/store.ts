import { getDb, type DB } from "./db.js";

/** A persisted memory row. */
export interface Memory {
  id: number;
  skill: string;
  key: string;
  value: string;
  /** Comma-separated tags, or `null` if none. */
  tags: string | null;
  created_at: number;
  updated_at: number;
}

/** A persisted session row. */
export interface Session {
  id: number;
  skill: string | null;
  started_at: number;
  ended_at: number | null;
  summary: string | null;
}

/** Normalize an array or CSV string of tags into a stored CSV string. */
function normalizeTags(tags?: string | string[]): string | null {
  if (tags === undefined) return null;
  const list = Array.isArray(tags) ? tags : tags.split(",");
  const cleaned = list.map((t) => t.trim()).filter((t) => t.length > 0);
  return cleaned.length > 0 ? cleaned.join(",") : null;
}

/**
 * Persistent, cross-session key/value memory for skills, backed by SQLite.
 *
 * Memories are namespaced by `skill` but can be {@link MemoryStore.share | shared}
 * across skills, delivering the "persistent memory, shared across skills" promise.
 */
export class MemoryStore {
  private readonly db: DB;

  /**
   * @param db - Optional database handle; defaults to the shared singleton.
   */
  constructor(db: DB = getDb()) {
    this.db = db;
  }

  /**
   * Create or update a memory for a skill. Re-setting an existing `(skill, key)`
   * overwrites the value/tags and refreshes `updated_at`.
   *
   * @returns The stored {@link Memory} row.
   */
  set(
    skill: string,
    key: string,
    value: string,
    tags?: string | string[],
  ): Memory {
    const now = Date.now();
    const tagStr = normalizeTags(tags);
    this.db
      .prepare(
        `INSERT INTO memories (skill, key, value, tags, created_at, updated_at)
         VALUES (@skill, @key, @value, @tags, @now, @now)
         ON CONFLICT(skill, key) DO UPDATE SET
           value = excluded.value,
           tags = excluded.tags,
           updated_at = excluded.updated_at`,
      )
      .run({ skill, key, value, tags: tagStr, now });
    return this.get(skill, key)!;
  }

  /**
   * Fetch a single memory by skill and key.
   *
   * @returns The {@link Memory}, or `null` if absent.
   */
  get(skill: string, key: string): Memory | null {
    const row = this.db
      .prepare(`SELECT * FROM memories WHERE skill = ? AND key = ?`)
      .get(skill, key) as Memory | undefined;
    return row ?? null;
  }

  /**
   * Delete a memory by skill and key.
   *
   * @returns `true` if a row was removed.
   */
  delete(skill: string, key: string): boolean {
    const info = this.db
      .prepare(`DELETE FROM memories WHERE skill = ? AND key = ?`)
      .run(skill, key);
    return info.changes > 0;
  }

  /**
   * List memories, optionally scoped to a single skill, newest first.
   */
  list(skill?: string): Memory[] {
    if (skill !== undefined) {
      return this.db
        .prepare(
          `SELECT * FROM memories WHERE skill = ? ORDER BY updated_at DESC`,
        )
        .all(skill) as Memory[];
    }
    return this.db
      .prepare(`SELECT * FROM memories ORDER BY updated_at DESC`)
      .all() as Memory[];
  }

  /**
   * Full-text-ish search across key, value, and tags using SQL `LIKE`.
   *
   * @param query - The substring to match (case-insensitive).
   */
  search(query: string): Memory[] {
    const like = `%${query}%`;
    return this.db
      .prepare(
        `SELECT * FROM memories
         WHERE key LIKE ? OR value LIKE ? OR tags LIKE ?
         ORDER BY updated_at DESC`,
      )
      .all(like, like, like) as Memory[];
  }

  /**
   * Recall memories for a skill, optionally filtered to a specific key, with an
   * optional result limit. Designed for agents to pull prior context at the
   * start of a session.
   *
   * @param skill - The skill namespace.
   * @param key - Optional exact key to filter by.
   * @param limit - Optional maximum number of rows.
   */
  recall(skill: string, key?: string, limit?: number): Memory[] {
    const clauses = ["skill = ?"];
    const params: unknown[] = [skill];
    if (key !== undefined) {
      clauses.push("key = ?");
      params.push(key);
    }
    let sql = `SELECT * FROM memories WHERE ${clauses.join(" AND ")} ORDER BY updated_at DESC`;
    if (limit !== undefined) {
      sql += ` LIMIT ?`;
      params.push(limit);
    }
    return this.db.prepare(sql).all(...params) as Memory[];
  }

  /**
   * Copy a memory from one skill to another, preserving its value and tags.
   * Implements cross-skill memory sharing.
   *
   * @returns The newly created memory under `toSkill`.
   * @throws If the source memory does not exist.
   */
  share(fromSkill: string, toSkill: string, key: string): Memory {
    const source = this.get(fromSkill, key);
    if (!source) {
      throw new Error(
        `Memory "${key}" not found for skill "${fromSkill}"`,
      );
    }
    return this.set(toSkill, key, source.value, source.tags ?? undefined);
  }

  /**
   * Record a completed session for a skill with a summary.
   *
   * @returns The stored {@link Session} row.
   */
  recordSession(skill: string, summary: string): Session {
    const now = Date.now();
    const info = this.db
      .prepare(
        `INSERT INTO sessions (skill, started_at, ended_at, summary)
         VALUES (?, ?, ?, ?)`,
      )
      .run(skill, now, now, summary);
    return this.db
      .prepare(`SELECT * FROM sessions WHERE id = ?`)
      .get(info.lastInsertRowid) as Session;
  }

  /**
   * Fetch recent sessions, optionally scoped to a skill, newest first.
   *
   * @param skill - Optional skill filter.
   * @param limit - Maximum rows to return (default 10).
   */
  recentSessions(skill?: string, limit = 10): Session[] {
    if (skill !== undefined) {
      return this.db
        .prepare(
          `SELECT * FROM sessions WHERE skill = ? ORDER BY started_at DESC LIMIT ?`,
        )
        .all(skill, limit) as Session[];
    }
    return this.db
      .prepare(`SELECT * FROM sessions ORDER BY started_at DESC LIMIT ?`)
      .all(limit) as Session[];
  }
}
