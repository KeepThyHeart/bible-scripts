#!/usr/bin/env node
'use strict';

/**
 * Driver for the machine translation of the Commentary Synthesis (task 0260).
 *
 *   node scripts/synthesis/synth.js init    --lang hi --source commentary_synthesis.db --ledger L.db --bible B.db [--pilot | --ranges 1001001-1999999,...]
 *   node scripts/synthesis/synth.js batch   --ledger L.db --dir D [--chars 24000] [--max-entries 12] [--limit N] [--job prompt.md] [--prefix b]
 *   node scripts/synthesis/synth.js ingest  --ledger L.db --dir D --lang hi [--model M] [--prompt-version v1]
 *   node scripts/synthesis/synth.js status  --ledger L.db
 *   node scripts/synthesis/synth.js manifest --ledger L.db --out D [--reviews r1.jsonl,r2.jsonl]
 *   node scripts/synthesis/synth.js sample  --ledger L.db --lang hi --n 20 --out review.md
 *   node scripts/synthesis/synth.js roundtrip --source commentary_synthesis.db
 *
 * A batch file D/<batch>.in.txt holds entries as
 *     @@@ ENTRY <id> @@@
 *     <encoded Markdown>
 * and the translator writes D/<batch>.out.txt in the same form. `ingest`
 * validates every entry (tokens, structure, language) and puts the passing
 * ones in the ledger; the others go back to pending for another run.
 */

const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const codec = require('../lib/codec');
const coding = require('./coding');
const ledger = require('./ledger');

// Pilot: Genesis 1-3, Psalm 23, John 1, Romans 8 (verse_id = book*1e6 + chapter*1e3 + verse).
const PILOT_RANGES = [[1001001, 1003999], [19023001, 19023999], [43001001, 43001999], [45008001, 45008999]];

function args(argv) {
  const a = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) a[k] = argv[++i]; else a[k] = true;
    } else a._.push(argv[i]);
  }
  return a;
}

function readSource(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  const info = db.prepare('SELECT compression FROM module_info').get();
  const d = db.prepare('SELECT dict_blob FROM compression_dictionary').get();
  const dict = d ? Buffer.from(d.dict_blob) : undefined;
  const rows = db.prepare('SELECT entry_id, verse_id_start s, verse_id_end e, content FROM commentary_entry ORDER BY entry_id').all();
  return rows.map((r) => ({ id: r.entry_id, s: r.s, e: r.e, t: codec.decodeSync(info.compression, typeof r.content === 'string' ? r.content : Buffer.from(r.content), dict) }));
}

/** The default Bible's text of the entry's verses, without trailing cross-reference parentheses. */
function verseTexts(bibleFile) {
  const db = new DatabaseSync(bibleFile, { readOnly: true });
  const rows = db.prepare('SELECT verse_id, text FROM bible_verse').all();
  const m = new Map(rows.map((r) => [r.verse_id, r.text]));
  return (s, e) => {
    const out = [];
    for (let v = s; v <= e; v++) if (m.has(v)) out.push(m.get(v));
    return out.join(' ').replace(/(\s*[(（][^()（）]*\d[^()（）]*[)）])+\s*$/u, '').replace(/\s+/g, ' ').trim();
  };
}

function cmdInit(a) {
  const verse = a.bible ? verseTexts(a.bible) : null;
  const ranges = a.ranges ? a.ranges.split(',').map((x) => x.split('-').map(Number)) : (a.pilot ? PILOT_RANGES : null);
  const entries = readSource(a.source).filter((r) => !ranges || ranges.some(([lo, hi]) => r.s >= lo && r.s <= hi));
  const db = ledger.open(a.ledger);
  const ins = db.prepare('INSERT OR IGNORE INTO entry(entry_id, verse_id_start, verse_id_end, verse_text, source_encoded, token_map) VALUES (?,?,?,?,?,?)');
  db.exec('BEGIN');
  for (const r of entries) {
    const { encoded, map } = coding.encodeEntry(r.t);
    ins.run(r.id, r.s, r.e, verse ? verse(r.s, r.e) : null, encoded, JSON.stringify(map));
  }
  db.exec('COMMIT');
  ledger.setMeta(db, 'lang', a.lang);
  ledger.setMeta(db, 'scope', a.pilot ? 'pilot' : 'full');
  console.log(`${entries.length} entries in ${a.ledger}`, ledger.counts(db));
}

function cmdBatch(a) {
  const db = ledger.open(a.ledger);
  const maxChars = +a.chars || 24000;
  const maxEntries = +a['max-entries'] || 12;
  const maxAttempts = +a['max-attempts'] || 3;
  fs.mkdirSync(a.dir, { recursive: true });
  const rows = db.prepare("SELECT entry_id, source_encoded, verse_text, attempts, error FROM entry WHERE status='pending' AND attempts < ? ORDER BY entry_id").all(maxAttempts);
  const prefix = a.prefix || 'b';
  const jobPrompt = a.job ? fs.readFileSync(a.job, 'utf8') : null;
  let n = fs.readdirSync(a.dir).filter((f) => f.startsWith(prefix) && f.endsWith('.in.txt')).length;
  const mark = db.prepare("UPDATE entry SET status='batched', batch=? WHERE entry_id=?");
  let cur = []; let size = 0; let made = 0;
  const flush = () => {
    if (!cur.length) return;
    const name = `${prefix}${String(++n).padStart(4, '0')}`;
    const outFile = path.resolve(a.dir, `${name}.out.txt`);
    const head = jobPrompt
      ? `${jobPrompt}\n\n=== YOUR JOB ===\nTranslate every entry below, following the instructions above. Write the complete result with ONE Write tool call to ${outFile} (same @@@ ENTRY <n> @@@ markers and order; nothing else). Do not read any other file and do not explore. Then reply exactly: done ${name} ${cur.length}\nA line \`@@@ FIX @@@ ...\` inside an entry names the validator error of an earlier attempt: avoid it.\n\n=== ENTRIES ===\n`
      : '';
    fs.writeFileSync(path.join(a.dir, `${name}.in.txt`), head + cur.map((r) => (r.verse_text
      ? `@@@ ENTRY ${r.entry_id} @@@\n@@@ VERSE (default Bible; quote headings from this text only) @@@\n${r.verse_text}\n${r.attempts && r.error ? `@@@ FIX @@@ ${r.error}\n` : ''}@@@ TEXT @@@\n${r.source_encoded}\n`
      : `@@@ ENTRY ${r.entry_id} @@@\n${r.source_encoded}\n`)).join(''));
    for (const r of cur) mark.run(name, r.entry_id);
    made++; cur = []; size = 0;
  };
  for (const r of rows) {
    if (a.limit && made >= +a.limit) break;
    if (cur.length && (size + r.source_encoded.length > maxChars || cur.length >= maxEntries)) flush();
    if (a.limit && made >= +a.limit) break;
    cur.push(r); size += r.source_encoded.length;
  }
  if (!a.limit || made < +a.limit) flush();
  console.log(`${made} batches written to ${a.dir}`, ledger.counts(db));
}

function parseOut(text) {
  const out = new Map();
  const re = /^@@@ ENTRY (\d+) @@@\n/gm;
  const marks = [...text.matchAll(re)];
  marks.forEach((m, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].index : text.length;
    let body = text.slice(m.index + m[0].length, end).replace(/\n+$/, '');
    const t = body.indexOf('@@@ TEXT @@@\n');
    if (body.startsWith('@@@ VERSE') && t >= 0) body = body.slice(t + 13);
    out.set(+m[1], body);
  });
  return out;
}

function cmdIngest(a) {
  const db = ledger.open(a.ledger);
  const lang = a.lang || ledger.getMeta(db, 'lang');
  const model = a.model || ledger.getMeta(db, 'model') || 'unknown';
  const pv = a['prompt-version'] || ledger.getMeta(db, 'prompt_version') || 'unknown';
  const batches = db.prepare("SELECT DISTINCT batch FROM entry WHERE status='batched'").all().map((r) => r.batch);
  const get = db.prepare('SELECT entry_id, source_encoded, verse_text FROM entry WHERE batch=? AND status=?');
  const ok = db.prepare("UPDATE entry SET status='done', output_encoded=?, error=NULL, model=?, prompt_version=?, finished_at=?, model_id=?, effort=?, method=? WHERE entry_id=?");
  const bad = db.prepare("UPDATE entry SET status='pending', attempts=attempts+1, error=?, batch=NULL WHERE entry_id=?");
  let done = 0; let failed = 0; let waiting = 0;
  const failures = [];
  db.exec('BEGIN');
  for (const b of batches) {
    const f = path.join(a.dir, `${b}.out.txt`);
    if (!fs.existsSync(f)) { waiting++; continue; }
    const outs = parseOut(fs.readFileSync(f, 'utf8'));
    for (const r of get.all(b, 'batched')) {
      const o = outs.get(r.entry_id);
      const problems = o === undefined ? ['entry missing from output'] : coding.validateTranslation(r.source_encoded, o, lang, { verseText: r.verse_text || undefined });
      if (problems.length) { bad.run(problems.join(' | ').slice(0, 500), r.entry_id); failed++; failures.push(`${r.entry_id}: ${problems.join(' | ')}`); } else {
        ok.run(o, model, pv, new Date().toISOString(), a['model-id'] || null, a.effort || null, a.method || null, r.entry_id); done++;
      }
    }
  }
  db.exec('COMMIT');
  if (failures.length) console.log(failures.slice(0, 40).join('\n'));
  console.log(`ingested: ${done} done, ${failed} failed (back to pending), ${waiting} batches without output yet`, ledger.counts(db));
}

function cmdStatus(a) {
  const db = ledger.open(a.ledger);
  console.log(ledger.getMeta(db, 'lang'), ledger.getMeta(db, 'scope'), ledger.counts(db));
  const t = db.prepare("SELECT COUNT(*) n, SUM(attempts) att FROM entry WHERE status='done'").get();
  console.log(`done entries ${t.n}, retries spent ${t.att}`);
}

/**
 * Per-book manifest: for each chapter, how many entries are translated, by which
 * model (licence name and exact id), at which effort, how (subagent or `claude -p`),
 * with which prompt version, and how many an Opus check sampled and flagged.
 * --reviews: JSONL lines {ids:[...], model, verdict} (verdict lines "ENTRY n: OK|ERROR ...").
 */
function cmdManifest(a) {
  const db = ledger.open(a.ledger);
  const lang = a.lang || ledger.getMeta(db, 'lang');
  const { BOOKS } = require('./books');
  const reviewed = new Map();
  for (const f of (a.reviews || '').split(',').filter(Boolean)) {
    for (const line of fs.readFileSync(f, 'utf8').split('\n').filter(Boolean)) {
      const r = JSON.parse(line);
      for (const m of String(r.verdict || '').matchAll(/^ENTRY (\d+): (OK|ERROR)\b(.*)$/gm)) {
        reviewed.set(+m[1], { model: r.model, error: m[2] === 'ERROR', note: m[3].trim() || undefined });
      }
    }
  }
  const rows = db.prepare('SELECT entry_id, verse_id_start v, status, attempts, model, model_id, effort, method, prompt_version, finished_at FROM entry ORDER BY entry_id').all();
  const books = new Map();
  const tally = (o, k) => { o[k ?? 'not recorded'] = (o[k ?? 'not recorded'] || 0) + 1; };
  for (const r of rows) {
    const b = Math.floor(r.v / 1e6); const c = Math.floor(r.v / 1e3) % 1000;
    if (!books.has(b)) books.set(b, new Map());
    const ch = books.get(b);
    if (!ch.has(c)) ch.set(c, { entries: 0, done: 0, model: {}, model_id: {}, effort: {}, method: {}, prompt_version: {}, retries: 0, opus_sampled: 0, opus_flagged: [], first: null, last: null });
    const x = ch.get(c);
    x.entries++;
    if (r.status !== 'done') continue;
    x.done++; x.retries += r.attempts;
    tally(x.model, r.model && r.model.replace(/\s*\(.*\)\s*$/, '')); tally(x.model_id, r.model_id); tally(x.effort, r.effort);
    tally(x.method, r.method || (/\(subagent\)/.test(r.model || '') ? 'subagent' : null)); tally(x.prompt_version, r.prompt_version);
    if (!x.first || r.finished_at < x.first) x.first = r.finished_at;
    if (!x.last || r.finished_at > x.last) x.last = r.finished_at;
    const rv = reviewed.get(r.entry_id);
    if (rv) { x.opus_sampled++; if (rv.error) x.opus_flagged.push(r.entry_id); }
  }
  const outDir = path.join(a.out, lang);
  fs.mkdirSync(outDir, { recursive: true });
  for (const [b, ch] of [...books].sort((p, q) => p[0] - q[0])) {
    const name = BOOKS.find(([n]) => n === b)[1].replace(/^\d:/, `${(BOOKS.find(([n]) => n === b)[1].match(/^(\d):/) || [])[1] || ''} `).split('|')[0].trim();
    const chapters = Object.fromEntries([...ch].sort((p, q) => p[0] - q[0]).map(([c, x]) => [c, x]));
    const file = path.join(outDir, `${String(b).padStart(2, '0')}-${name.replace(/\s+/g, '')}.json`);
    fs.writeFileSync(file, `${JSON.stringify({ lang, book: b, name, generated: new Date().toISOString(), chapters }, null, 1)}\n`);
    console.log(file);
  }
}

function cmdSample(a) {
  const db = ledger.open(a.ledger);
  const rows = db.prepare("SELECT * FROM entry WHERE status='done' AND verse_id_start >= ? AND verse_id_start <= ? ORDER BY entry_id").all(+a.min || 0, +a.max || 99999999);
  const n = Math.min(+a.n || 20, rows.length);
  const pick = [];
  for (let i = 0; i < n; i++) pick.push(rows[Math.floor((i * rows.length) / n)]);
  const loc = a.lang ? require('./localise').localiser(require('./module-meta').LANGS[a.lang].code) : undefined;
  const md = (a.header ? `${fs.readFileSync(a.header, 'utf8')}\n\n` : '') + (a.glossary ? `## Approved glossary and style notes\n\n${fs.readFileSync(a.glossary, 'utf8')}\n\n## Sample\n\n` : '') + pick.map((r) => {
    const map = JSON.parse(r.token_map);
    const src = coding.decodeEntry(r.source_encoded, map);
    const tr = coding.decodeEntry(r.output_encoded, map, undefined, loc);
    return `# ENTRY ${r.entry_id} (verse ${r.verse_id_start})\n\n## ENGLISH\n\n${src}\n\n## TRANSLATION (tokens restored to English text)\n\n${tr}\n\n## DEFAULT BIBLE VERSE\n\n${r.verse_text || ''}\n\n## ENGLISH KJV PHRASES (same order as the ### headings)\n\n${map.kjv.map((k, i) => `${i + 1}. ${k}`).join('\n')}\n\n---\n`;
  }).join('\n');
  fs.writeFileSync(a.out, md);
  console.log(`${n} entries written to ${a.out}`);
}

function cmdRoundtrip(a) {
  const entries = readSource(a.source);
  let bad = 0; let tokens = 0;
  for (const r of entries) {
    const { encoded, map } = coding.encodeEntry(r.t);
    tokens += Object.keys(map.tokens).length;
    if (coding.decodeEntry(encoded, map) !== r.t) { bad++; console.log(`MISMATCH entry ${r.id}`); }
    const p = coding.validateTranslation(encoded, encoded, 'en', { skipLanguage: true });
    if (p.length) { bad++; console.log(`INVALID entry ${r.id}: ${p.join(' | ')}`); }
  }
  console.log(`${entries.length} entries, ${tokens} tokens, ${bad} problems`);
  process.exit(bad ? 1 : 0);
}

const a = args(process.argv.slice(2));
const cmd = a._[0];
const cmds = { init: cmdInit, batch: cmdBatch, ingest: cmdIngest, status: cmdStatus, manifest: cmdManifest, sample: cmdSample, roundtrip: cmdRoundtrip };
if (!cmds[cmd]) { console.error(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^[\s\S]*?\/\*\*/, '')); process.exit(2); }
cmds[cmd](a);
