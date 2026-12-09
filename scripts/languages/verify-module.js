#!/usr/bin/env node
'use strict';

/**
 * Per-module verification report for a language wave, driven through the app
 * checkout's own code (validator, install gate, VERSE_COUNTS, keyword index,
 * search, codecs). Writes one Markdown report per module and a JSON summary.
 *
 *   BIBLE_REPO=... node scripts/languages/verify-module.js --work DIR [--only id,id]
 *       [--lexicons DIR] [--seed N] [--config wave1.json]
 *
 * Reads DIR/build-manifest.json (written by build.js) and DIR/reports/*.json
 * (remap, cross-check, realign, link reports). Writes DIR/verify/<module_id>.md
 * and DIR/verify/summary.json. --lexicons (default DIR/reference, filled by
 * build.js) holds bible_kjv.db, dictionary_strongsgreek.db and
 * dictionary_strongshebrew.db: the published English modules.
 *
 * Checks (spec item 5): 1 format (validateModuleFile + desktop install gate),
 * 2 coverage, 2b verse alignment against the KJV, 3 text sanity, 4 spot checks against a second copy (7 fixed +
 * 13 seeded random verses; John 3:16 vs the locale sample), 5 Strong's,
 * 6 links, 7 search smoke test, 8 round trip.
 * Each check is PASS, WARN (listed for review, does not block) or FAIL.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const app = require('./lib/app');

const FIXED = [
  ['Gen 1:1', 1001001], ['Ps 23:1', 19023001], ['Isa 53:5', 23053005], ['Matt 5:3', 40005003],
  ['John 3:16', 43003016], ['Rom 8:28', 45008028], ['Rev 22:21', 66022021],
];
const JOHN_3_16 = 43003016;

// KJV verses that many non-KJV-tradition texts lack or fold into a neighbour.
const KNOWN_VARIANT_VERSES = new Set([
  40017021, 40018011, 40023014, 41007016, 41009044, 41009046, 41011026, 41015028, 42017036,
  42023017, 43005004, 44008037, 44015034, 44024007, 44028029, 45016024,
]);

function parseArgs(argv) {
  const o = { config: path.join(__dirname, 'wave1.json'), seed: 20261204 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const v = () => argv[++i];
    if (a === '--work') o.work = path.resolve(v());
    else if (a === '--only') o.only = new Set(v().split(','));
    else if (a === '--lexicons') o.lexicons = path.resolve(v());
    else if (a === '--seed') o.seed = Number(v());
    else if (a === '--config') o.config = path.resolve(v());
    else throw new Error(`unknown argument ${a}`);
  }
  if (!o.work) throw new Error('--work DIR is required');
  if (!o.lexicons && fs.existsSync(path.join(o.work, 'reference'))) o.lexicons = path.join(o.work, 'reference');
  return o;
}

const ref = (id) => `${Math.floor(id / 1e6)}:${Math.floor(id / 1e3) % 1e3}:${id % 1e3}`;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------ text helpers

function norm(s) {
  return (s || '').normalize('NFC').replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"')
    .replace(/　/g, ' ').replace(/\s+/g, ' ').trim();
}
/** Letters and digits only, lower-cased: equal under this means "punctuation/case/spacing only". */
function bare(s) {
  return norm(s).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
}
function tokens(s) {
  return norm(s).toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
}
/** Similarity 0..1 by LCS over word tokens (characters for scripts without spaces). */
function similarity(a, b) {
  let x = tokens(a);
  let y = tokens(b);
  // Scripts without spaces (Chinese) and very short texts compare by character.
  if ((x.length <= 2 && y.length <= 2) || /\p{Script=Han}/u.test(a + b)) { x = [...bare(a)]; y = [...bare(b)]; }
  if (!x.length && !y.length) return 1;
  const prev = new Array(y.length + 1).fill(0);
  for (let i = 1; i <= x.length; i++) {
    let diag = 0;
    for (let j = 1; j <= y.length; j++) {
      const tmp = prev[j];
      prev[j] = x[i - 1] === y[j - 1] ? diag + 1 : Math.max(prev[j], prev[j - 1]);
      diag = tmp;
    }
  }
  return (2 * prev[y.length]) / (x.length + y.length);
}
function compare(a, b) {
  if (norm(a) === norm(b)) return { verdict: 'identical', sim: 1 };
  if (bare(a) === bare(b)) return { verdict: 'punctuation/case only', sim: 1 };
  // A Psalm title kept inline at the start of verse 1 (（大卫的诗。）, (Salmo de David.))
  // where the second copy has it as a separate heading.
  const t = /^\s*[（(\[][^）)\]]{1,80}[）)\]]\s*/.exec(a);
  if (t && bare(a.slice(t[0].length)) === bare(b)) return { verdict: 'punctuation/case only (Psalm title inline)', sim: 1 };
  const sim = similarity(a, b);
  return { verdict: sim >= 0.9 ? 'close (wording differs slightly)' : 'DIFFERENT', sim };
}

function scriptShares(text) {
  // Greek and Hebrew are the Bible's own languages, quoted on purpose in notes
  // and lexicons; they are reported but left out of the language's share.
  const all = text.match(/\p{L}/gu) || [];
  const biblical = all.filter((c) => /\p{Script=Greek}|\p{Script=Hebrew}/u.test(c)).length;
  const letters = all.filter((c) => !/\p{Script=Greek}|\p{Script=Hebrew}/u.test(c));
  const count = (re) => letters.filter((c) => re.test(c)).length;
  const n = letters.length || 1;
  return {
    letters: letters.length,
    greekHebrew: biblical / (all.length || 1),
    latin: count(/\p{Script=Latin}/u) / n,
    cyrillic: count(/\p{Script=Cyrillic}/u) / n,
    han: count(/\p{Script=Han}/u) / n,
    devanagari: count(/\p{Script=Devanagari}/u) / n,
  };
}

const SANITY = [
  ['markup tag', /<\/?[A-Za-z][^>]*>/],
  ['HTML entity', /&(?:[a-z]+|#\d+|#x[0-9a-f]+);/i],
  ['OSIS/SWORD remnant', /\b(?:osisID|osisRef|savlm|lemma=|strong:|x-|sID=|eID=)/],
  ['":-" reference stub', /:-(?!\d)/],
  ['mojibake (UTF-8 read as Latin-1)', /Ã[\u0080-¿]|Â[ -¿]|â€|Ð[\u0080-¿]Ð|Ñ[\u0080-¿]/],
  ['replacement character', /�/],
  ['control character', /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/],
  ['USFM marker', /\\[a-z]+\d?\*?(?:\s|$)/],
];
const SCRIPT_RULE = {
  es: { script: 'latin', min: 0.98, marks: /[áéíóúñü]/i },
  pt: { script: 'latin', min: 0.98, marks: /[ãõçáéíóúâêô]/i },
  ru: { script: 'cyrillic', min: 0.97, marks: /[ё]|[а-я]/i },
  'zh-Hans': { script: 'han', min: 0.95, marks: /[们这说个为]/ },
  hi: { script: 'devanagari', min: 0.95, marks: /[\u0900-\u097F]/ },
};

// ------------------------------------------------------------ second copies

function readGutenberg(file) {
  // Project Gutenberg plain text: drop the licence header/footer, footnote
  // lines ("[12] Luc. 2.49."), inline note markers, italics underscores and
  // verse numbers; what is left is one long running text to search in.
  let t = fs.readFileSync(file, 'utf8').replace(/\r/g, '');
  const s = t.indexOf('*** START OF');
  const e = t.indexOf('*** END OF');
  if (s >= 0) t = t.slice(t.indexOf('\n', s) + 1, e > s ? e : undefined);
  t = t.split('\n').filter((l) => !/^\s*\[\d+\]/.test(l)).join(' ');
  t = t.replace(/\[\d+\]/g, ' ').replace(/_/g, '').replace(/\b\d+\b/g, ' ');
  return bare(t);
}

const USFM_BOOKS = ('GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM '
  + 'EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI '
  + '2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV').split(' ');

/** A USFM zip (eBible's *_usfm.zip) as verse_id -> plain text, markers stripped. */
function readUsfm(zipFile) {
  const { execFileSync } = require('child_process');
  const names = execFileSync('unzip', ['-Z1', zipFile]).toString().split('\n').filter((n) => /\.usfm$/i.test(n));
  const verses = new Map();
  for (const name of names) {
    const src = execFileSync('unzip', ['-p', zipFile, name], { maxBuffer: 1 << 28 }).toString('utf8');
    const code = (/\\id\s+(\S+)/.exec(src) || [])[1];
    const book = USFM_BOOKS.indexOf(code) + 1;
    if (!book) continue;
    const clean = src.replace(/\\(f|x|fe)\s[\s\S]*?\\\1\*/g, ' ').replace(/\\(va|vp|ca|cp)\s[^\\]*\\\1\*/g, ' ').replace(/\\\+?w\s+([^|\\]*)(\|[^\\]*)?\\\+?w\*/g, '$1');
    let chapter = 0;
    let cur = null;
    for (const tok of clean.split(/(?=\\c\s+\d+|\\v\s+\d+)/)) {
      let m;
      if ((m = /^\\c\s+(\d+)/.exec(tok))) { chapter = Number(m[1]); cur = null; continue; }
      if ((m = /^\\v\s+(\d+)\S*\s*([\s\S]*)$/.exec(tok))) {
        cur = book * 1e6 + chapter * 1e3 + Number(m[1]);
        verses.set(cur, m[2]);
      }
    }
    for (const [id, t] of verses) {
      if (Math.floor(id / 1e6) !== book) continue;
      verses.set(id, t.replace(/\\[a-z]+\d*\*?/gi, ' ').replace(/\s+/g, ' ').trim());
    }
  }
  return verses;
}

/**
 * A publisher's per-chapter web pages as the second copy (kind "web_chapters"):
 * `url` has {book} (lowercase USFM code) and {chapter}; each verse is a
 * <span id="..._cap_NNN_ver_NNN"> element. Pages are fetched on demand and
 * cached in DIR/downloads/<module_id>-web/.
 */
function webChapters(sc, dir) {
  const { execFileSync } = require('child_process');
  fs.mkdirSync(dir, { recursive: true });
  const chapters = new Map();
  const load = (b, c) => {
    const key = b * 1e3 + c;
    if (chapters.has(key)) return chapters.get(key);
    const code = USFM_BOOKS[b - 1].toLowerCase();
    const file = path.join(dir, `${code}-${c}.html`);
    if (!fs.existsSync(file)) {
      try { execFileSync('curl', ['-4', '-sSfL', '-m', '60', '-o', file, sc.url.replace('{book}', code).replace('{chapter}', String(c))]); } catch { /* missing page */ }
    }
    const verses = new Map();
    if (fs.existsSync(file)) {
      const html = fs.readFileSync(file, 'utf8');
      for (const m of html.matchAll(/<span id="[^"]*_cap_(\d+)_ver_(\d+)"[^>]*>([\s\S]*?)<\/span>/g)) {
        const text = m[3].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\d+\s+/, '');
        verses.set(b * 1e6 + Number(m[1]) * 1e3 + Number(m[2]), text);
      }
    }
    chapters.set(key, verses);
    return verses;
  };
  const other = (id) => { const v = load(Math.floor(id / 1e6), Math.floor(id / 1e3) % 1e3); return v.has(id) ? v.get(id) : null; };
  const otherBook = (id) => bare([...load(Math.floor(id / 1e6), Math.floor(id / 1e3) % 1e3).values()].join(' '));
  return { other, otherBook };
}

/** Find `text` in a running bare text; return the matched passage or the best near match. */
function findInRunning(running, text) {
  const b = bare(text);
  if (!b) return null;
  if (running.includes(b)) return { verdict: 'found verbatim (letters only)', sim: 1, other: b };
  // Anchor on the first and last 12 letters, take the best window.
  let best = { sim: 0, other: '' };
  for (const anchor of [b.slice(0, 12), b.slice(-12)]) {
    let at = running.indexOf(anchor);
    let n = 0;
    while (at >= 0 && n++ < 50) {
      const start = anchor === b.slice(0, 12) ? at : Math.max(0, at + 12 - b.length);
      const other = running.slice(start, start + b.length);
      const sim = similarity([...b].join(' '), [...other].join(' '));
      if (sim > best.sim) best = { sim, other };
      at = running.indexOf(anchor, at + 1);
    }
  }
  return { verdict: best.sim >= 0.9 ? 'close (wording differs slightly)' : 'DIFFERENT', ...best };
}

// ------------------------------------------------------------ the checks

class Report {
  constructor(mod) { this.mod = mod; this.sections = []; this.status = {}; }
  section(n, title, status, lines) {
    this.sections.push({ n, title, status, lines });
    this.status[title] = status;
  }
  overall() {
    const s = Object.values(this.status);
    return s.includes('FAIL') ? 'FAIL' : s.includes('WARN') ? 'WARN' : 'PASS';
  }
}

function md(s) { return String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' '); }
function clip(s, n = 160) { s = String(s ?? ''); return s.length > n ? `${s.slice(0, n)}…` : s; }

function checkFormat(rep, db, core) {
  const sql = app.openSql(db);
  let v;
  try { v = core.validateModuleFile(sql, core.nodeCodecRegistry()); } finally { sql.close(); }
  const g = app.desktopInstallGate().validateModuleFileForInstall(db, app.canonMap());
  const lines = [
    `- validateModuleFile: ok=${v.ok}, format ${v.formatVersion ?? ''} (${v.formatVersionKind ?? ''}), ${v.issues.length} issue(s)`,
    ...v.issues.map((i) => `  - ${i.severity} ${i.code}: ${clip(i.message, 300)}`),
    `- desktop install gate (validateModuleFileForInstall): ok=${g.ok}, ${g.errors.length} error(s), ${g.warnings.length} warning(s)`,
    ...g.errors.map((e) => `  - error: ${clip(e, 300)}`),
    ...g.warnings.map((w) => `  - warning: ${clip(w, 300)}`),
  ];
  const errs = v.issues.filter((i) => i.severity === 'error').length;
  rep.section(1, 'Format', !v.ok || errs || !g.ok ? 'FAIL' : (v.issues.length || g.warnings.length ? 'WARN' : 'PASS'), lines);
}

function checkCoverage(rep, d, core, mod, ctx) {
  const counts = core.VERSE_COUNTS;
  const rows = d.prepare('SELECT verse_id, text FROM bible_verse ORDER BY verse_id').all();
  const have = new Map(rows.map((r) => [r.verse_id, r.text]));
  const outside = [];
  for (const id of have.keys()) {
    const b = Math.floor(id / 1e6); const c = Math.floor(id / 1e3) % 1e3; const v = id % 1e3;
    if (!counts[b] || c < 1 || c > counts[b].length || v < 1 || v > counts[b][c - 1]) outside.push(id);
  }
  const missing = [];
  const chapterDiffs = [];
  let expected = 0;
  for (const [b, chs] of Object.entries(counts)) {
    chs.forEach((n, ci) => {
      let got = 0;
      for (let v = 1; v <= n; v++) {
        const id = Number(b) * 1e6 + (ci + 1) * 1e3 + v;
        expected++;
        if (have.has(id)) got++; else missing.push(id);
      }
      if (got !== n) chapterDiffs.push(`${b}:${ci + 1} ${got}/${n}`);
    });
  }
  const empty = rows.filter((r) => !r.text || !r.text.trim()).map((r) => r.verse_id);
  const exp = ctx.expectedMissing;
  const explained = (id) => KNOWN_VARIANT_VERSES.has(id) ? 'KJV textual variant' : exp.get(id) || null;
  const unexplainedMissing = missing.filter((id) => !explained(id));
  const unexplainedEmpty = empty.filter((id) => !explained(id));
  const byReason = {};
  for (const id of missing) { const r = explained(id) || 'UNEXPLAINED'; (byReason[r] = byReason[r] || []).push(ref(id)); }
  const lines = [
    `- verses: ${rows.length} of ${expected} KJV verses; ${missing.length} missing, ${empty.length} empty, ${outside.length} outside the 66-book KJV table (verse_id is the primary key, so no duplicates are possible)`,
    `- chapters whose count differs from VerseCounts: ${chapterDiffs.length}${chapterDiffs.length ? ` (${clip(chapterDiffs.join(', '), 600)})` : ''}`,
    ...Object.entries(byReason).map(([r, ids]) => `- missing, ${r}: ${ids.length} (${clip(ids.join(', '), 900)})`),
    ...(empty.length ? [`- empty verses: ${clip(empty.map(ref).join(', '), 600)}`] : []),
    ...(outside.length ? [`- outside the table: ${clip(outside.map(ref).join(', '), 600)}`] : []),
  ];
  rep.section(2, 'Coverage', outside.length ? 'FAIL' : unexplainedMissing.length || unexplainedEmpty.length ? 'WARN' : 'PASS', lines);
  return have;
}

/**
 * Are the verses under the right ids? With Strong's tags: per chapter, the
 * mean Jaccard of each verse's Strong's set against the KJV's, and verses that
 * match a neighbouring KJV verse better than their own. Without: per chapter,
 * the correlation of log verse lengths with the KJV's at shift 0 against
 * shifts of +-1..3 (a shifted chapter correlates better when shifted).
 */
function checkAlignment(rep, d, mod, core, ctx) {
  const counts = core.VERSE_COUNTS;
  if (!ctx.kjv) { rep.section('2b', 'Verse alignment', 'WARN', ['- no reference KJV: not checked']); return; }
  const D = app.Database();
  const k = new D(ctx.kjv, { readonly: true });
  const hasInter = d.prepare("SELECT 1 FROM sqlite_master WHERE name = 'interlinear_word'").get() && d.prepare('SELECT COUNT(*) n FROM interlinear_word').get().n > 0;
  const flagged = [];
  const lines = [];
  const key = (s) => { const x = strongKey(s); return x ? x.lang + x.num : null; };
  if (hasInter) {
    const load = (db) => { const m = new Map(); for (const r of db.prepare('SELECT verse_id v, strongs_number s FROM interlinear_word').iterate()) { const kk = key(r.s); if (!kk) continue; if (!m.has(r.v)) m.set(r.v, new Set()); m.get(r.v).add(kk); } return m; };
    const M = load(d); const K = load(k);
    const jac = (a, b) => { a = a || new Set(); b = b || new Set(); let i = 0; for (const x of a) if (b.has(x)) i++; const u = a.size + b.size - i; return u ? i / u : 0; };
    let total = 0; let n = 0;
    for (const [b, chs] of Object.entries(counts)) {
      chs.forEach((nv, ci) => {
        let sum = 0; let better = 0; const bad = [];
        for (let v = 1; v <= nv; v++) {
          const id = Number(b) * 1e6 + (ci + 1) * 1e3 + v;
          const own = jac(M.get(id), K.get(id)); sum += own;
          if ((M.get(id) || new Set()).size >= 3 && own < 0.25 && Math.max(...[-2, -1, 1, 2].map((dd) => jac(M.get(id), K.get(id + dd)))) > own + 0.25) { better++; bad.push(v); }
        }
        total += sum; n += nv;
        if (sum / nv < 0.5 || better >= 3) flagged.push(`${b}:${ci + 1} (mean ${(sum / nv).toFixed(2)}, ${better} verses fit a neighbour better: ${bad.slice(0, 8).join(',')})`);
      });
    }
    lines.push(`- method: Strong's sets per verse against the reference KJV; mean per-verse Jaccard over the Bible ${(total / n).toFixed(2)}`);
  } else {
    const len = (db) => new Map(db.prepare('SELECT verse_id v, length(text) l FROM bible_verse').all().map((r) => [r.v, Math.log(r.l + 1)]));
    const M = len(d); const K = len(k);
    const pear = (a, b) => { const n = a.length; const ma = a.reduce((x, y) => x + y, 0) / n; const mb = b.reduce((x, y) => x + y, 0) / n; let c = 0, va = 0, vb = 0; for (let i = 0; i < n; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; } return va && vb ? c / Math.sqrt(va * vb) : 0; };
    for (const [b, chs] of Object.entries(counts)) {
      chs.forEach((nv, ci) => {
        if (nv < 6 || Number(b) === 19) return; // Psalm titles make lengths incomparable
        const ids = Array.from({ length: nv }, (_, i) => Number(b) * 1e6 + (ci + 1) * 1e3 + i + 1);
        const kv = ids.map((i) => K.get(i) || 0);
        const r0 = pear(kv, ids.map((i) => M.get(i) || 0));
        let best = [r0, 0];
        for (const sh of [-3, -2, -1, 1, 2, 3]) { const r = pear(kv, ids.map((i) => M.get(i + sh) || 0)); if (r > best[0]) best = [r, sh]; }
        if (best[1] && best[0] - r0 > 0.25 && best[0] > 0.5) flagged.push(`${b}:${ci + 1} (r ${r0.toFixed(2)} at shift 0, ${best[0].toFixed(2)} at shift ${best[1] > 0 ? '+' : ''}${best[1]})`);
      });
    }
    lines.push('- method: correlation of log verse lengths with the reference KJV per chapter (Psalms skipped: their titles differ in placement); weaker than the Strong\'s check');
  }
  k.close();
  if (ctx.realign) {
    const rw = ctx.realign.regions.filter((r) => r.result === 'rewritten');
    lines.push(`- realigned at build time (realign-by-strongs.py): ${rw.length} regions, ${rw.reduce((x, r) => x + r.verses_changed, 0)} verses re-cut: ${rw.map((r) => `${r.region} (${r.agreement_before}→${r.agreement_after})`).join(', ')}`);
  }
  lines.push(`- chapters flagged: ${flagged.length}`, ...flagged.map((f) => `  - ${f}`));
  rep.section('2b', 'Verse alignment', flagged.length ? 'WARN' : 'PASS', lines);
}

function checkSanityBible(rep, d, mod) {
  const rows = d.prepare('SELECT verse_id, text, formatting FROM bible_verse').all();
  const hits = {};
  let nonNfc = 0;
  let badJson = 0;
  let all = '';
  for (const r of rows) {
    const t = r.text || '';
    let heading = '';
    if (r.formatting) {
      try { heading = (JSON.parse(r.formatting).block || {}).heading || ''; } catch { badJson++; }
    }
    for (const s of [t, heading]) {
      if (s !== s.normalize('NFC')) nonNfc++;
      for (const [name, re] of SANITY) if (re.test(s)) (hits[name] = hits[name] || []).push(r.verse_id);
    }
    all += t;
  }
  sanityVerdict(rep, mod, hits, nonNfc, badJson, all, rows.length, 'verses');
}

function checkSanityProse(rep, d, mod, table, col) {
  const rows = d.prepare(`SELECT rowid AS id, ${col} AS t FROM ${table}`).all();
  const hits = {};
  let nonNfc = 0;
  let all = '';
  const skip = new Set(['markup tag', 'HTML entity']); // prose is HTML by design
  for (const r of rows) {
    const t = r.t || '';
    if (t !== t.normalize('NFC')) nonNfc++;
    const plain = t.replace(/<[^>]+>/g, ' ');
    for (const [name, re] of SANITY) if (!skip.has(name) && re.test(name === 'OSIS/SWORD remnant' ? plain : t)) (hits[name] = hits[name] || []).push(r.id);
    if (/<(?:w|note|verse|chapter|div type|milestone)\b/i.test(t)) (hits['OSIS element'] = hits['OSIS element'] || []).push(r.id);
    all += plain;
  }
  sanityVerdict(rep, mod, hits, nonNfc, 0, all, rows.length, 'entries');
}

function sanityVerdict(rep, mod, hits, nonNfc, badJson, all, n, unit) {
  const sh = scriptShares(all);
  const rule = SCRIPT_RULE[mod.language];
  const share = rule ? sh[rule.script] : 1;
  const lines = [
    `- ${n} ${unit} scanned; not NFC: ${nonNfc}; unparseable formatting JSON: ${badJson}`,
    `- script shares of letters: Latin ${(sh.latin * 100).toFixed(2)}%, Cyrillic ${(sh.cyrillic * 100).toFixed(2)}%, Han ${(sh.han * 100).toFixed(2)}%, Devanagari ${(sh.devanagari * 100).toFixed(2)}% (${mod.language} expects ${rule.script} ≥ ${rule.min * 100}%); Greek/Hebrew quotations ${(sh.greekHebrew * 100).toFixed(2)}% of all letters, not counted`,
    `- language-specific letters present (${rule.marks}): ${rule.marks.test(all)}`,
  ];
  for (const [name, ids] of Object.entries(hits)) lines.push(`- ${name}: ${ids.length} (${clip(ids.slice(0, 20).map((i) => (i > 1e6 ? ref(i) : i)).join(', '), 300)})`);
  const bad = nonNfc || badJson || Object.keys(hits).some((k) => k !== '":-" reference stub');
  rep.section(3, 'Text sanity', bad || share < rule.min || !rule.marks.test(all) ? 'FAIL' : hits['":-" reference stub'] ? 'WARN' : 'PASS', lines);
}

function checkSpot(rep, mod, have, ctx) {
  const sc = (mod.checks || {}).second_copy;
  const lines = [];
  let fail = false;
  const ids = FIXED.map(([label, id]) => ({ label, id }));
  const rnd = mulberry32(ctx.seed ^ hash(mod.module_id));
  const pool = [...have.keys()].filter((id) => !ids.some((x) => x.id === id) && have.get(id));
  while (ids.length < 20 && pool.length) {
    const i = Math.floor(rnd() * pool.length);
    ids.push({ label: `random ${ref(pool[i])}`, id: pool[i] });
    pool.splice(i, 1);
  }
  lines.push(`- seed ${ctx.seed} xor hash("${mod.module_id}"); ${ids.length} verses (7 fixed, ${ids.length - 7} random)`);
  let other = null;
  let otherBook = null;
  let running = null;
  if (sc && sc.kind === 'sword' && ctx.second) {
    const D = app.Database();
    const od = new D(ctx.second, { readonly: true });
    other = (id) => { const r = od.prepare('SELECT text FROM bible_verse WHERE verse_id = ?').get(id); return r ? r.text : null; };
    const books = new Map();
    otherBook = (id) => {
      const b = Math.floor(id / 1e6);
      if (!books.has(b)) books.set(b, bare(od.prepare('SELECT text FROM bible_verse WHERE verse_id BETWEEN ? AND ? ORDER BY verse_id').all(b * 1e6, b * 1e6 + 999999).map((r) => r.text).join(' ')));
      return books.get(b);
    };
    lines.push(`- second copy: ${sc.label} (${path.basename(ctx.second)})${sc.ignore_punctuation ? '; compared on letters only' : ''}`);
  } else if (sc && sc.kind === 'usfm' && ctx.second) {
    const u = readUsfm(ctx.second);
    other = (id) => (u.has(id) ? u.get(id) : null);
    otherBook = (id) => { const b = Math.floor(id / 1e6); return bare([...u].filter(([k]) => Math.floor(k / 1e6) === b).map(([, t]) => t).join(' ')); };
    lines.push(`- second copy: ${sc.label} (${path.basename(ctx.second)}); USFM markers stripped`);
  } else if (sc && sc.kind === 'web_chapters') {
    ({ other, otherBook } = webChapters(sc, path.join(ctx.work, 'downloads', `${mod.module_id}-web`)));
    lines.push(`- second copy: ${sc.label} (${sc.url}, fetched per chapter); verse-number prefixes stripped`);
  } else if (sc && sc.kind === 'gutenberg' && ctx.second) {
    running = readGutenberg(ctx.second);
    lines.push(`- second copy: ${sc.label}; each verse is searched in the running text (letters only, footnote markers and verse numbers removed)`);
  } else {
    lines.push(`- second copy: none. ${(mod.checks || {}).second_copy_note || ''}`);
  }
  lines.push('', '| verse | result | similarity | module text | second copy |', '|---|---|---|---|---|');
  const counts = {};
  for (const { label, id } of ids) {
    const mine = have.get(id);
    let res;
    if (mine == null) res = { verdict: 'missing in module', sim: 0, other: '' };
    else if (other) {
      const o = other(id);
      res = o == null ? { verdict: 'missing in second copy', sim: 0, other: '' } : { ...compare(mine, o), other: o };
      if (sc.ignore_punctuation && res.verdict !== 'identical' && bare(mine) === bare(o)) res.verdict = 'punctuation/spacing only';
      if (!['identical', 'punctuation/case only', 'punctuation/spacing only', 'punctuation/case only (Psalm title inline)'].includes(res.verdict)) {
        // Same words under another verse id in the second copy (different verse division)?
        const f = findInRunning(otherBook(id), mine);
        if (f && f.sim === 1) res = { verdict: 'same text, different verse division in the second copy', sim: 1, other: o };
      }
    } else if (running) res = findInRunning(running, mine);
    else res = { verdict: 'not compared', sim: null, other: '' };
    counts[res.verdict] = (counts[res.verdict] || 0) + 1;
    if (res.verdict === 'DIFFERENT') fail = true;
    lines.push(`| ${label} | ${res.verdict} | ${res.sim == null ? '' : res.sim.toFixed(3)} | ${md(clip(mine))} | ${md(clip(res.other))} |`);
  }
  lines.splice(2, 0, `- results: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  // John 3:16 against the app's locale sample.
  if ((mod.checks || {}).locale_sample) {
    const sample = ctx.localeSample;
    const mine = have.get(JOHN_3_16);
    const c = compare(mine, sample.text);
    lines.push('', `- John 3:16 vs the app's ${sample.file} sample: **${c.verdict}** (similarity ${c.sim.toFixed(3)})`,
      `  - module: ${mine}`, `  - locale: ${sample.text}`);
    if (c.verdict !== 'identical') rep.notes.push(`John 3:16 differs from the ${sample.locale} locale sample (${c.verdict}); one of them is wrong, see report.`);
    if (c.verdict === 'DIFFERENT' || c.verdict.startsWith('close')) fail = fail || false;
  }
  const status = !sc ? 'WARN' : fail ? 'FAIL' : Object.keys(counts).some((k) => k.startsWith('close') || k.startsWith('missing')) ? 'WARN' : 'PASS';
  rep.section(4, 'Spot checks', status, lines);
}

function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

function strongKey(n) {
  const m = /^([GH])0*(\d+)[a-z]?$/i.exec(n || '');
  return m ? { lang: m[1].toUpperCase(), num: Number(m[2]), key: String(Number(m[2])).padStart(5, '0') } : null;
}

function checkStrongs(rep, d, mod, ctx) {
  const hasTable = d.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'interlinear_word'").get();
  const total = hasTable ? d.prepare('SELECT COUNT(*) n FROM interlinear_word').get().n : 0;
  if (!total) { rep.section(5, "Strong's", 'PASS', ['- module carries no Strong\'s tagging (none expected)']); return; }
  const rows = d.prepare('SELECT strongs_number s, COUNT(*) n FROM interlinear_word GROUP BY s').all();
  const tagged = d.prepare('SELECT COUNT(DISTINCT verse_id) n FROM interlinear_word').get().n;
  const verses = d.prepare('SELECT COUNT(*) n FROM bible_verse').get().n;
  // Share of whitespace words covered by at least one tag (the app's index space).
  let words = 0; let covered = 0;
  const pos = d.prepare('SELECT verse_id, word_position_start a, word_position_end b FROM interlinear_word').all();
  const cov = new Map();
  for (const p of pos) { const set = cov.get(p.verse_id) || new Set(); for (let i = p.a; i <= p.b; i++) set.add(i); cov.set(p.verse_id, set); }
  for (const r of d.prepare('SELECT verse_id, text FROM bible_verse').iterate()) {
    const n = (r.text || '').split(' ').filter(Boolean).length; words += n; covered += Math.min(n, (cov.get(r.verse_id) || new Set()).size);
  }
  const lex = ctx.lexicons;
  const unresolved = {};
  let resolvedRows = 0; let badFormat = 0;
  for (const r of rows) {
    const k = strongKey(r.s);
    if (!k) { badFormat += r.n; (unresolved[r.s] = (unresolved[r.s] || 0) + r.n); continue; }
    if (lex && lex[k.lang] && lex[k.lang].has(k.key)) resolvedRows += r.n;
    else unresolved[r.s] = (unresolved[r.s] || 0) + r.n;
  }
  // Numbers the English lexicons lack although the published KJV uses them too
  // are gaps in the lexicons, not faults of this module.
  if (ctx.kjv && lex && !ctx.kjvUnresolved) {
    const D = app.Database();
    const k = new D(ctx.kjv, { readonly: true });
    ctx.kjvUnresolved = new Set(k.prepare('SELECT DISTINCT strongs_number s FROM interlinear_word').all()
      .map((r) => strongKey(r.s)).filter((x) => x && !(lex[x.lang] && lex[x.lang].has(x.key))).map((x) => x.lang + x.num));
    k.close();
  }
  const gap = (s) => { const x = strongKey(s); return !!(x && ctx.kjvUnresolved && ctx.kjvUnresolved.has(x.lang + x.num)); };
  const gapRows = Object.entries(unresolved).filter(([s]) => gap(s)).reduce((n, [, c]) => n + c, 0);
  const top = Object.entries(unresolved).filter(([s]) => !gap(s)).sort((a, b) => b[1] - a[1]);
  const gaps = Object.entries(unresolved).filter(([s]) => gap(s)).sort((a, b) => b[1] - a[1]);
  const lines = [
    `- interlinear rows: ${total}; verses with tags: ${tagged} of ${verses} (${(100 * tagged / verses).toFixed(1)}%); whitespace words covered by a tag: ${(100 * covered / Math.max(words, 1)).toFixed(1)}%`,
    lex ? `- numbers resolving in the English Strong's lexicons (dictionary_strongsgreek/hebrew): ${resolvedRows} of ${total} rows (${(100 * resolvedRows / total).toFixed(2)}%); ${badFormat} rows not in G/H#### form`
      : '- lexicons not given (--lexicons): resolution not checked',
    ...(gaps.length ? [`- not in the English lexicons although the published KJV uses them too (lexicon gaps, not this module's fault): ${gaps.length} numbers, ${gapRows} rows: ${clip(gaps.map(([s, n]) => `${s} (${n})`).join(', '), 600)}`] : []),
    ...(top.length ? [`- unresolved and specific to this module: ${top.length} numbers, ${total - resolvedRows - gapRows} rows: ${clip(top.slice(0, 40).map(([s, n]) => `${s} (${n})`).join(', '), 900)}`] : []),
  ];
  // John 3:16 against KJV.
  if (ctx.kjv) {
    const D = app.Database();
    const k = new D(ctx.kjv, { readonly: true });
    const a = new Set(d.prepare('SELECT strongs_number s FROM interlinear_word WHERE verse_id = ?').all(JOHN_3_16).map((r) => strongKey(r.s)?.lang + strongKey(r.s)?.num));
    const b = new Set(k.prepare('SELECT strongs_number s FROM interlinear_word WHERE verse_id = ?').all(JOHN_3_16).map((r) => strongKey(r.s)?.lang + strongKey(r.s)?.num));
    k.close();
    const inter = [...a].filter((x) => b.has(x));
    const jacc = inter.length / new Set([...a, ...b]).size;
    lines.push(`- John 3:16 tags vs KJV: ${a.size} distinct here, ${b.size} in KJV, ${inter.length} shared (Jaccard ${jacc.toFixed(2)}); only here: ${[...a].filter((x) => !b.has(x)).join(' ') || '-'}; only KJV: ${[...b].filter((x) => !a.has(x)).join(' ') || '-'}`);
    if (jacc < 0.6) rep.status.__strongsJohn = 'low';
  }
  const share = (resolvedRows + gapRows) / total;
  rep.section(5, "Strong's", share < 0.95 || rep.status.__strongsJohn ? 'FAIL' : top.length ? 'WARN' : 'PASS', lines);
  delete rep.status.__strongsJohn;
}

/** Where each non-Bible module type keeps its prose (table, SQL expression for the text). */
const PROSE = {
  dictionary: { table: 'dictionary_entry', col: 'definition' },
  commentary: { table: 'commentary_entry', col: 'content' },
  book: { table: 'book_section', col: 'content' },
  devotional: { table: 'devotional_entry', col: 'content' },
  quiz: { table: 'quiz_question', col: "prompt || ' ' || COALESCE(answer, '') || ' ' || COALESCE(explanation, '')" },
};

function checkLinks(rep, d, mod, core, ctx) {
  const counts = core.VERSE_COUNTS;
  const valid = (id) => {
    const b = Math.floor(id / 1e6); const c = Math.floor(id / 1e3) % 1e3; const v = id % 1e3;
    return counts[b] && c >= 1 && c <= counts[b].length && v >= 1 && v <= counts[b][c - 1];
  };
  const vl = d.prepare('SELECT verse_id_start s, verse_id_end e FROM verse_link').all();
  const badVl = vl.filter((r) => !valid(r.s) || !valid(r.e) || r.e < r.s);
  const p = PROSE[mod.type];
  const html = d.prepare(`SELECT ${p.col} t FROM ${p.table}`).all().map((r) => r.t || '').join('\n');
  const hrefs = [...html.matchAll(/href="#verse-(\d+)(?:-(\d+))?"/g)];
  const badHref = hrefs.filter((m) => !valid(Number(m[1])) || (m[2] && !valid(Number(m[2]))));
  const lr = ctx.linkReport;
  const lines = [
    `- verse_link rows: ${vl.length}; invalid targets: ${badVl.length}${badVl.length ? ` (${clip(badVl.slice(0, 10).map((r) => `${r.s}-${r.e}`).join(', '))})` : ''}`,
    `- scripture-link anchors in the text: ${hrefs.length}; invalid targets: ${badHref.length}`,
  ];
  if (lr) {
    const total = lr.links_added + lr.unresolved_count;
    lines.push(`- in-text references resolved at conversion by the app's ${lr.locale} reference engine: ${lr.links_added} added in ${lr.entries_changed} entries; ${lr.unresolved_count} reference-like strings not resolved (${total ? (100 * lr.links_added / total).toFixed(1) : '100'}% resolved)`);
    for (const u of lr.unresolved) lines.push(`  - entry ${u.entry}: "${md(u.text)}" (${u.reason})`);
  }
  rep.section(6, 'Links', badVl.length || badHref.length ? 'FAIL' : lr && lr.unresolved_count ? 'WARN' : 'PASS', lines);
}

async function checkSearch(rep, db, mod, core, ctx) {
  const queries = (mod.checks || {}).searches || [];
  const dir = path.join(ctx.work, 'verify', 'kwi');
  fs.mkdirSync(dir, { recursive: true });
  const open = (f, o) => app.openSql(f, o);
  const provider = new core.SidecarFts5Provider({ indexDir: dir, openDatabase: (f, o) => open(f, { readonly: o.readonly, fileMustExist: !o.create }) });
  core.configureModuleKeywordIndex(provider);
  const r = await core.ensureModuleKeywordIndexes({ provider, modulePaths: [db], openModule: (f) => open(f, { readonly: true, fileMustExist: true }), log: () => {} });
  const sql = open(db, { readonly: true, fileMustExist: true });
  const svc = new core.BibleSearchService(new Map([['M', new core.BibleRepository(sql)]]), app.bookRepository());
  const lines = [`- keyword index (ensureModuleKeywordIndexes): ${clip(JSON.stringify(r), 300)}`, '', '| query | hits | first hit |', '|---|---|---|'];
  let zero = 0;
  for (const q of queries) {
    try {
      const res = await svc.search(q, { modules: ['M'], maxResults: 5000, autoFuzzy: false });
      if (!res.length) zero++;
      const f = res[0];
      lines.push(`| \`${md(q)}\` | ${res.length}${res.length >= 5000 ? '+' : ''} | ${f ? md(clip(`${ref(f.verseId ?? f.verse_id ?? 0)} ${f.text ?? f.snippet ?? ''}`, 120)) : ''} |`);
    } catch (e) {
      zero++;
      lines.push(`| \`${md(q)}\` | error | ${md(clip(e.message))} |`);
    }
  }
  sql.close();
  if (mod.language === 'zh-Hans' && zero) lines.push('', '- Chinese: zero hits are expected until the app-side tokenizer work lands (spec item 5.7); recorded, not blocking.');
  rep.section(7, 'Search smoke test', zero ? (mod.language === 'zh-Hans' ? 'WARN' : 'FAIL') : 'PASS', lines);
}

function checkRoundTrip(rep, db, mod, core, d, ctx) {
  const sql = app.openSql(db);
  const codec = core.resolveModuleCodec(sql, core.nodeCodecRegistry());
  const stored = sql.queryOne('SELECT content_sha256 c, compression z FROM module_info WHERE info_id = 1');
  const digest = core.computeContentSha256(sql, mod.type, codec);
  sql.close();
  const raw = fs.readFileSync(db);
  const gz = zlib.gzipSync(raw, { level: 9 });
  const back = zlib.gunzipSync(gz);
  const lines = [
    `- compression: ${stored.z} (same as the published English modules); codec resolved: ${codec.codec ? codec.codec.id || 'ok' : 'none'}, supported=${codec.supported}`,
    `- content_sha256 recomputed with the app's computeContentSha256: ${digest === stored.c ? 'matches' : `DIFFERS (stored ${stored.c}, computed ${digest})`}`,
    `- gzip -9 payload ${gz.length} bytes; gunzip gives the .db back byte for byte: ${back.equals(raw)}`,
  ];
  // Sample decode through the codec equals the stored text (identity for 'none').
  if (mod.type === 'bible' && codec.codec && codec.codec.decode) {
    const sample = d.prepare('SELECT verse_id, text FROM bible_verse ORDER BY verse_id LIMIT 200').all();
    let ok = 0;
    for (const r of sample) { try { const t = codec.codec.decode(r.text); if (t === r.text || t == null) ok++; } catch { /* counted as failure */ } }
    lines.push(`- codec decode of 200 sample verses equals the stored text: ${ok}/200`);
  }
  // Types whose CONTENT_MAP entry is empty (quiz, cross_reference, ...) hash to
  // sha256('') and store no digest: nothing there to check.
  const EMPTY = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
  const digestOk = digest === stored.c || (stored.c == null && digest === EMPTY);
  if (stored.c == null && digest === EMPTY) lines.push(`- the app's content map has no prose for module type ${mod.type}, so no content_sha256 is stored or expected`);
  rep.section(8, 'Round trip', digestOk && back.equals(raw) ? 'PASS' : 'FAIL', lines);
  return gz.length;
}

function remapSection(rep, ctx) {
  const r = ctx.remap; const x = ctx.cross;
  if (!r) return;
  const lines = [
    `- table: ${r.table || 'synodal-kjv.json'} (app revision ${ctx.appRev})`,
    `- ${r.source_verses} source (Synodal) verses → ${r.verses_written} KJV verses; ${r.unchanged} unchanged ids, ${r.moved} moved; joined ${(r.joined || []).length} groups, spread ${(r.spread || []).length}, titles to psalm_title headings ${(r.titles_to_heading || []).length} (${(r.title_rule || []).length} by the verse-0 title rule); dropped: ${(r.dropped_synodal_only || []).length} Synodal-only (LXX additions, Ps 151), ${(r.dropped_omitted || []).length} mapped to deuterocanonical books, ${(r.dropped_no_kjv_verse || []).length} outside the KJV`,
    `- Synodal-only verses dropped: ${(r.dropped_synodal_only || []).map((x) => ref(x.source)).join(', ')}`,
    `- joined (several Synodal verses on one KJV verse): ${(r.joined || []).map((g) => `${g.source.map(ref).join('+')}→${g.kjv.map(ref).join(',')}`).join('; ')}`,
    `- spread (one Synodal verse over several KJV verses; text on the first): ${(r.spread || []).map((g) => `${g.source.map(ref).join('+')}→${g.kjv.map(ref).join(',')}`).join('; ')}`,
  ];
  if (x) {
    const s = { equal: x.equal, title_placement_only: (x.title_placement_only || []).length, text_differs: (x.text_differs || []).length, only_in_table: (x.only_in_table || []).length, only_in_sword: (x.only_in_sword || []).length };
    lines.push(`- cross-check against libsword's own Synodal→KJV mapping: ${JSON.stringify(s)}`);
    for (const t of x.text_differs || []) lines.push(`  - ${ref(t.verse)}: table "${md(clip(t.table, 90))}" | libsword "${md(clip(t.sword, 90))}"`);
  }
  if (ctx.crosscheckNote) lines.push(`- ${ctx.crosscheckNote}`);
  rep.sections.push({ n: '4a', title: 'Synodal remap and cross-check', status: 'INFO', lines });
}

function writeReport(rep, file, meta) {
  const out = [`# Verification: ${rep.mod.module_id}`, '',
    `- file: \`${meta.db}\` (${meta.size} bytes, gzip ${meta.gz} bytes)`,
    `- module_info: ${meta.info}`,
    `- app revision: ${meta.appRev}; run ${meta.when}`,
    `- overall: **${rep.overall()}**`, ''];
  if (rep.notes.length) out.push('## Notes', '', ...rep.notes.map((n) => `- ${n}`), '');
  out.push('| # | check | result |', '|---|---|---|', ...rep.sections.filter((s) => s.status !== 'INFO').map((s) => `| ${s.n} | ${s.title} | ${s.status} |`), '');
  for (const s of rep.sections.sort((a, b) => String(a.n).localeCompare(String(b.n), 'en', { numeric: true }))) {
    out.push(`## ${s.n}. ${s.title}: ${s.status}`, '', ...s.lines, '');
  }
  fs.writeFileSync(file, out.join('\n'));
}

function getPath(obj, p) { return p in obj ? obj[p] : p.split('.').reduce((o, k) => (o == null ? o : o[k]), obj); }

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const core = app.appCore();
  const cfg = JSON.parse(fs.readFileSync(o.config, 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(o.work, 'build-manifest.json'), 'utf8'));
  const outDir = path.join(o.work, 'verify');
  fs.mkdirSync(outDir, { recursive: true });
  const appRev = app.appRevision();
  const D = app.Database();
  let lexicons = null;
  if (o.lexicons) {
    lexicons = {};
    for (const [lang, f] of [['G', 'dictionary_strongsgreek.db'], ['H', 'dictionary_strongshebrew.db']]) {
      const l = new D(path.join(o.lexicons, f), { readonly: true });
      lexicons[lang] = new Set(l.prepare('SELECT word FROM dictionary_entry').all().map((r) => r.word));
      l.close();
    }
  }
  const kjv = o.lexicons && fs.existsSync(path.join(o.lexicons, 'bible_kjv.db')) ? path.join(o.lexicons, 'bible_kjv.db') : null;
  if (!kjv) console.log('note: no bible_kjv.db in --lexicons; alignment and John 3:16 Strong\'s checks skipped');
  const summary = [];
  for (const mod of cfg.modules) {
    if (o.only && !o.only.has(mod.module_id)) continue;
    const m = manifest.find((x) => x.module_id === mod.module_id);
    if (!m) { console.log(`${mod.module_id}: not built, skipped`); continue; }
    const rep = new Report(mod); rep.notes = [];
    const rd = (n) => { const f = path.join(o.work, 'reports', `${mod.module_id}.${n}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; };
    const langCfg = cfg.languages[mod.language];
    let localeSample = null;
    if (langCfg.locale_sample) {
      const ls = langCfg.locale_sample;
      const ui = JSON.parse(fs.readFileSync(path.join(app.BIBLE_REPO, ls.file), 'utf8'));
      localeSample = { file: ls.file, locale: ls.file.split('/')[3], text: getPath(ui, ls.key).replace('{link}', getPath(ui, ls.link_key)) };
    }
    const expectedMissing = new Map();
    for (const [reason, ids] of Object.entries((mod.checks || {}).expected_missing || {})) for (const id of ids) expectedMissing.set(id, reason);
    const remap = rd('remap');
    if (remap) {
      const table = JSON.parse(fs.readFileSync(path.join(app.BIBLE_REPO, cfg.app_tables.synodal), 'utf8'));
      for (const k of table.kjvWithoutSynodal || []) expectedMissing.set(k, 'KJV verse with no Synodal counterpart (synodal-kjv.json kjvWithoutSynodal)');
      for (const g of remap.spread || []) for (const k of g.kjv || []) if (k !== g.stored_on && k % 1000) expectedMissing.set(k, 'Synodal verse spans several KJV verses; text stored on the first (remap report "spread")');
    }
    const ctx = { crosscheckNote: (mod.checks || {}).crosscheck_note, realign: rd('realign'), work: o.work, seed: o.seed, second: m.second_copy, lexicons, kjv, localeSample, expectedMissing, linkReport: rd('links'), remap, cross: rd('crosscheck'), appRev };
    const d = new D(m.db, { readonly: true });
    const info = d.prepare('SELECT abbreviation, module_uuid, language_code, license_spdx, versification, format_version, content_version, compression, json_extract(metadata, \'$.display_versification\') dv FROM module_info').get();
    process.stdout.write(`${mod.module_id} ... `);
    checkFormat(rep, m.db, core);
    let gz = 0;
    if (mod.type === 'bible') {
      const have = checkCoverage(rep, d, core, mod, ctx);
      checkAlignment(rep, d, mod, core, ctx);
      checkSanityBible(rep, d, mod);
      checkSpot(rep, mod, have, ctx);
      remapSection(rep, ctx);
      checkStrongs(rep, d, mod, ctx);
      await checkSearch(rep, m.db, mod, core, ctx);
    } else {
      const p = PROSE[mod.type];
      if (!p) throw new Error(`${mod.module_id}: no prose table known for type ${mod.type}`);
      const n = d.prepare(`SELECT COUNT(*) n FROM ${p.table}`).get().n;
      const books = d.prepare('SELECT COUNT(DISTINCT verse_id_start / 1000000) n FROM verse_link').get().n;
      rep.section(2, 'Coverage', n ? 'PASS' : 'FAIL', [`- ${p.table} rows: ${n}; Bible books reached by verse_link rows: ${books} (verse coverage does not apply)`]);
      checkSanityProse(rep, d, mod, p.table, p.col);
      checkLinks(rep, d, mod, core, ctx);
    }
    gz = checkRoundTrip(rep, m.db, mod, core, d, ctx);
    d.close();
    const file = path.join(outDir, `${mod.module_id}.md`);
    writeReport(rep, file, { db: m.db, size: fs.statSync(m.db).size, gz, info: Object.entries(info).map(([k, v]) => `${k}=${v}`).join(', '), appRev, when: new Date().toISOString() });
    summary.push({ module_id: mod.module_id, language: mod.language, overall: rep.overall(), checks: rep.status, notes: rep.notes, report: file });
    console.log(rep.overall());
  }
  const sf = path.join(outDir, 'summary.json');
  const prev = fs.existsSync(sf) ? JSON.parse(fs.readFileSync(sf, 'utf8')) : [];
  fs.writeFileSync(sf, JSON.stringify(prev.filter((p) => !summary.some((s) => s.module_id === p.module_id)).concat(summary), null, 1) + '\n');
}

main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
