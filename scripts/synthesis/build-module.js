#!/usr/bin/env node
'use strict';

/**
 * Builds commentary_synthesis_<lang>.db from a translation ledger (task 0260).
 * Starts from the English module (schema, module_feature, schema_version, verse links),
 * replaces entries by the decoded, localised translations (deflate with a dictionary built
 * from the translated text), updates module_info, recomputes the content digest and writes
 * the token map (English originals of every reference/attribution, KJV phrases) next to it.
 *
 *   node --no-warnings scripts/synthesis/build-module.js --lang hi --ledger hi.db \
 *        --english commentary_synthesis.db --out commentary_synthesis_hi.db [--model "Claude Haiku,Claude Sonnet"]  (default: the models recorded in the ledger)
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const sqlite3 = require('sqlite3');
const codec = require('../lib/codec');
const { computeContentSha256 } = require('../lib/content-digest');
const coding = require('./coding');
const ledger = require('./ledger');
const meta = require('./module-meta');
const { localiser } = require('./localise');

function adler32(buf) {
  let a = 1; let b = 0;
  for (const x of buf) { a = (a + x) % 65521; b = (b + a) % 65521; }
  return ((b << 16) | a) >>> 0;
}

function glossaryTitles(lang) {
  const t = fs.readFileSync(path.join(__dirname, 'glossary', `${lang}.md`), 'utf8');
  const titles = {};
  for (const k of ['T0', 'T1', 'T2']) {
    const m = new RegExp(`^${k}:\\s*(.+)$`, 'm').exec(t);
    if (!m) throw new Error(`glossary ${lang}: no ${k} line`);
    titles[k] = m[1].trim();
  }
  return titles;
}

function uuidFor(lang) {
  const f = path.join(__dirname, 'data', 'uuids.json');
  const m = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
  const key = `commentary_synthesis_${meta.LANGS[lang].code}`;
  if (!m[key]) { m[key] = crypto.randomUUID(); fs.writeFileSync(f, `${JSON.stringify(m, null, 1)}\n`); }
  return m[key];
}

function wordCount(text, lang) {
  if (lang === 'zh-Hans') return (text.match(/[一-鿿]/g) || []).length + (text.match(/[A-Za-z0-9]+/g) || []).length;
  return text.split(/\s+/).filter(Boolean).length;
}

function a(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i += 2) o[argv[i].replace(/^--/, '')] = argv[i + 1];
  return o;
}

async function main() {
  const o = a(process.argv.slice(2));
  const lang = o.lang;
  const L = meta.LANGS[lang];
  if (!L) throw new Error(`unknown language ${lang}`);
  const titles = glossaryTitles(lang);
  const loc = localiser(L.code);

  fs.copyFileSync(o.english, o.out);
  const db = new DatabaseSync(o.out);
  const led = ledger.open(o.ledger);
  const done = led.prepare("SELECT entry_id, token_map, output_encoded, model, prompt_version, finished_at FROM entry WHERE status='done' ORDER BY entry_id").all();
  // The translator model(s): every model that contributed entries (--model overrides).
  const models = o.model ? o.model.split(',') : [...new Set(done.map((r) => r.model).filter(Boolean))];
  const model = meta.modelNames(models);
  const en = db.prepare('SELECT * FROM module_info').get();
  const doneIds = new Set(done.map((r) => r.entry_id));

  // Decode + localise.
  const texts = new Map();
  for (const r of done) texts.set(r.entry_id, coding.decodeEntry(r.output_encoded, JSON.parse(r.token_map), titles, loc));

  // Dictionary: the last 32 KiB of a spread sample of the translated text (any bytes are a valid preset dictionary).
  const ids = [...texts.keys()];
  const sample = [];
  const step = Math.max(1, Math.floor(ids.length / 120));
  for (let i = 0; i < ids.length; i += step) sample.push(texts.get(ids[i]));
  let dict = Buffer.from(sample.join('\n'), 'utf8');
  if (dict.length > 32768) dict = dict.subarray(dict.length - 32768);

  db.exec('BEGIN');
  const existing = db.prepare('SELECT entry_id FROM commentary_entry').all().map((r) => r.entry_id);
  const del = db.prepare('DELETE FROM commentary_entry WHERE entry_id = ?');
  const delLink = db.prepare("DELETE FROM verse_link WHERE source_type='commentary_entry' AND source_id = ?");
  for (const id of existing) if (!doneIds.has(id)) { del.run(id); delLink.run(id); }
  const upd = db.prepare('UPDATE commentary_entry SET content = ?, word_count = ? WHERE entry_id = ?');
  for (const [id, text] of texts) upd.run(codec.encodeRow('deflate', text, dict), wordCount(text, lang), id);
  db.prepare('DELETE FROM compression_dictionary').run();
  db.prepare("INSERT INTO compression_dictionary(codec, dict_id, dict_blob, trained_from) VALUES ('deflate', ?, ?, ?)")
    .run(adler32(dict), dict, JSON.stringify({ samples: sample.length, bytes: dict.length, tool: 'tail of spread sample (task 0260)' }));
  const run = done[0] || {};
  const info = JSON.parse(en.metadata);
  info.translation = {
    kind: 'machine-translation',
    model,
    models: [...new Set(models.map((m) => meta.modelNames(m)))].sort(),
    prompt_version: run.prompt_version || null,
    translated_through: done.reduce((m, r) => (r.finished_at > m ? r.finished_at : m), ''),
    source_module_uuid: en.module_uuid,
    source_content_version: en.content_version,
    source_content_sha256: en.content_sha256,
    default_bible: L.bible,
    entries: texts.size,
    token_map: `commentary_synthesis_${L.code}.tokenmap.jsonl.gz`,
  };
  info.license.attribution = `${info.license.attribution} ${meta.notice(lang, model)}`;
  delete info.v02_upgrade;
  db.prepare(`UPDATE module_info SET module_uuid=?, abbreviation=?, full_name=?, content_version=?, compression='deflate',
    description=?, language_code=?, right_to_left=?, copyright=?, created_date=?, metadata=? WHERE info_id=1`).run(
    uuidFor(lang), L.abbr, meta.fullName(lang, titles.T0), `${en.content_version}-${L.code}.1`,
    meta.description(lang, model, en.description), L.code, L.rtl, meta.copyright(lang, model, en.copyright),
    new Date().toISOString().replace('T', ' ').slice(0, 19), JSON.stringify(info));
  db.exec('COMMIT');
  db.exec('VACUUM');
  db.close();

  // Content digest (async sqlite3 driver, as the validator).
  const sdb = new sqlite3.Database(o.out);
  const digest = await computeContentSha256(sdb, 'commentary');
  await new Promise((res, rej) => sdb.run('UPDATE module_info SET content_sha256 = ? WHERE info_id = 1', [digest], (e) => (e ? rej(e) : res())));
  await new Promise((res) => sdb.close(res));

  // Token map for the later localisation pass.
  const tm = done.map((r) => JSON.stringify({ id: r.entry_id, ...JSON.parse(r.token_map) })).join('\n');
  fs.writeFileSync(path.join(path.dirname(o.out), `commentary_synthesis_${L.code}.tokenmap.jsonl.gz`), zlib.gzipSync(tm));
  console.log(`${o.out}: ${texts.size} entries, content_sha256 ${digest}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
