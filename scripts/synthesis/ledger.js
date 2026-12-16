'use strict';

/**
 * Resumable per-language ledger for the Synthesis translation (task 0260):
 * one SQLite file per language, one row per entry. Uses node:sqlite
 * (Node 22.5+), so the translation tooling needs no native build.
 *
 * status: pending -> batched -> done, or back to pending (attempts+1,
 * error set) when validation fails. A failed entry is re-run, never patched.
 */

const { DatabaseSync } = require('node:sqlite');

function open(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS entry (
      entry_id INTEGER PRIMARY KEY,
      verse_id_start INTEGER, verse_id_end INTEGER,
      verse_text TEXT,                  -- default Bible's text of the verse (headings must quote it)
      source_encoded TEXT NOT NULL,
      token_map TEXT NOT NULL,          -- JSON {tokens:{...}, kjv:[...]}
      status TEXT NOT NULL DEFAULT 'pending',
      batch TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      error TEXT,
      output_encoded TEXT,
      model TEXT, prompt_version TEXT, finished_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_entry_status ON entry(status);
  `);
  const cols = new Set(db.prepare('PRAGMA table_info(entry)').all().map((c) => c.name));
  // Added in round 6: exact model id, effort and how it was run (for the per-book manifest).
  for (const c of ['model_id', 'effort', 'method']) if (!cols.has(c)) db.exec(`ALTER TABLE entry ADD COLUMN ${c} TEXT`);
  return db;
}

function setMeta(db, key, value) {
  db.prepare('INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, String(value));
}

function getMeta(db, key) {
  const r = db.prepare('SELECT value FROM meta WHERE key=?').get(key);
  return r ? r.value : null;
}

function counts(db) {
  const out = {};
  for (const r of db.prepare('SELECT status, COUNT(*) n FROM entry GROUP BY status').all()) out[r.status] = r.n;
  return out;
}

module.exports = { open, setMeta, getMeta, counts };
