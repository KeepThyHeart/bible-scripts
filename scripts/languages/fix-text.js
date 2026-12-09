#!/usr/bin/env node
'use strict';

/**
 * Apply documented one-off repairs of source defects to a built module, then refresh content_sha256.
 *
 *   BIBLE_REPO=... node scripts/languages/fix-text.js MODULE.db FIXES.json [--report FILE]
 *
 * FIXES.json is a list of { table, column, key, id, old, new, why }: in the row whose `key` column
 * equals `id`, `old` (which must occur exactly once) is replaced by `new`. A fix whose `old` text is
 * not found stops the build, so a corrected upstream release is noticed instead of silently skipped.
 * Used for the Hindi tW (task 0261: a mojibake sequence in one upstream entry); the module's
 * `metadata.text_fixes` records each fix.
 */

const fs = require('fs');
const { appCore, openSql, Database } = require('./lib/app');

function main() {
  const argv = process.argv.slice(2);
  const pos = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--report');
  const rep = argv.includes('--report') ? argv[argv.indexOf('--report') + 1] : null;
  if (pos.length !== 2) { console.error('Usage: fix-text.js MODULE.db FIXES.json [--report FILE]'); process.exit(2); }
  const [dbPath, fixesPath] = pos;
  const fixes = JSON.parse(fs.readFileSync(fixesPath, 'utf8'));
  const D = Database();
  const db = new D(dbPath);
  const done = [];
  db.transaction(() => {
    for (const f of fixes) {
      const row = db.prepare(`SELECT ${f.column} AS v FROM ${f.table} WHERE ${f.key} = ?`).get(f.id);
      if (!row) throw new Error(`fix-text: no row ${f.table}.${f.key} = ${f.id}`);
      const parts = String(row.v).split(f.old);
      if (parts.length !== 2) throw new Error(`fix-text: ${JSON.stringify(f.old)} occurs ${parts.length - 1} times in ${f.table}.${f.key} = ${f.id} (expected once)`);
      db.prepare(`UPDATE ${f.table} SET ${f.column} = ? WHERE ${f.key} = ?`).run(parts.join(f.new), f.id);
      done.push({ table: f.table, key: f.key, id: f.id, old: f.old, new: f.new, why: f.why });
    }
    const info = db.prepare('SELECT metadata FROM module_info WHERE info_id = 1').get();
    const meta = info.metadata ? JSON.parse(info.metadata) : {};
    meta.text_fixes = (meta.text_fixes || []).concat(done);
    db.prepare('UPDATE module_info SET metadata = ? WHERE info_id = 1').run(JSON.stringify(meta));
  })();
  const type = db.prepare('SELECT module_type FROM module_info WHERE info_id = 1').get().module_type;
  db.close();
  const core = appCore();
  const sql = openSql(dbPath, { readonly: false, fileMustExist: true });
  sql.execute('UPDATE module_info SET content_sha256 = ? WHERE info_id = 1',
    [core.computeContentSha256(sql, type, core.resolveModuleCodec(sql, core.nodeCodecRegistry()))]);
  sql.close();
  if (rep) fs.writeFileSync(rep, JSON.stringify(done, null, 1) + '\n');
  console.log(`fix-text: ${done.length} fix(es) applied`);
}

main();
