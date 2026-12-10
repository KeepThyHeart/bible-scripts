#!/usr/bin/env node
'use strict';
/**
 * Re-stamp module_info.content_sha256 of an already built module with the app's own digest
 * (computeContentSha256 from the Bible checkout in BIBLE_REPO), writing a copy; the content, uuid, version and
 * every other column are untouched. Used when scripts/lib/content-digest.js changed its column order (task 0261).
 *
 *   node scripts/languages/restamp-digest.js IN.db OUT.db
 *   node scripts/languages/restamp-digest.js --in-place MODULE.db      (also stamps a module that had no digest)
 */
const fs = require('fs');
const { appCore, Database, openSql } = require('./lib/app');

function main() {
  const args = process.argv.slice(2);
  const inPlace = args[0] === '--in-place';
  const [src, dst] = inPlace ? [args[1], args[1]] : args;
  if (!src || !dst || (src === dst) !== inPlace) { console.error('Usage: restamp-digest.js IN.db OUT.db | --in-place MODULE.db'); process.exit(2); }
  const D = Database();
  const probe = new D(src, { readonly: true });
  const type = probe.prepare('SELECT module_type FROM module_info WHERE info_id = 1').get().module_type;
  probe.close();
  const tmp = `${dst}.tmp`;
  const rd = new D(src, { readonly: true });
  rd.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`); // a consistent snapshot, no WAL files left behind
  rd.close();
  const core = appCore();
  const sql = openSql(tmp, { readonly: false, fileMustExist: true });
  const digest = core.computeContentSha256(sql, type, core.resolveModuleCodec(sql, core.nodeCodecRegistry()));
  sql.execute('UPDATE module_info SET content_sha256 = ? WHERE info_id = 1', [digest]);
  sql.close();
  for (const x of [`${dst}-wal`, `${dst}-shm`]) fs.rmSync(x, { force: true });
  fs.renameSync(tmp, dst);
  console.log(`${dst}: content_sha256 ${digest}`);
}

main();
