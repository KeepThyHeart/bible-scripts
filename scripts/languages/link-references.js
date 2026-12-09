#!/usr/bin/env node
'use strict';

/**
 * Turn the Bible references written in the text of a non-English commentary or
 * dictionary into structured links, with the app's own reference engine for
 * that language (`referenceEngineFor(<tag>)`).
 *
 *   BIBLE_REPO=... node scripts/languages/link-references.js MODULE.db --locale pt-BR [--report FILE] [--dry-run]
 *
 * The app's CommentaryLinkProcessor only parses English references, so a
 * module in another language has to carry its references already resolved:
 *   - each reference found in text outside an existing <a> becomes
 *     <a href="#verse-<start>[-<end>]" class="scripture-link">…</a>, the
 *     markup CommentaryLinkProcessor itself emits (and Door43 modules use);
 *   - a verse_link row (link_type 'reference') is added for it.
 * Every string that looks like a reference (a word followed by chapter:verse)
 * but did not resolve is listed in the report. content_sha256 is recomputed.
 *
 * References are taken as KJV-numbered (the format's only numbering), unless
 * `--numbering synodal --table synodal-kjv.json` says the source cites the
 * Russian Synodal Bible: each reference is then checked against the Synodal
 * verse counts and mapped to KJV ids through the app's table (a verse in a
 * group goes to the group's first KJV verse at the start of a range, its last
 * at the end).
 */

const fs = require('fs');
const { appCore, openSql, Database } = require('./lib/app');

const TABLES = {
  dictionary: { table: 'dictionary_entry', id: 'entry_id', columns: ['definition'], sourceType: 'dictionary_entry' },
  commentary: { table: 'commentary_entry', id: 'entry_id', columns: ['content'], sourceType: 'commentary_entry' },
  book: { table: 'book_section', id: 'section_id', columns: ['content'], sourceType: 'book_section' },
};

// "word 3:16", "1 word 3:16", "词3:16": a run of letters (optionally after a
// leading book number) followed by chapter and verse. Deliberately loose: it
// only decides what gets listed as "looks like a reference, not resolved".
const LOOKS_LIKE_REF = /(?:[1-4]\s?)?[\p{L}][\p{L}\p{M}.]{0,24}\.?\s?\d{1,3}\s?:\s?\d{1,3}(?:\s?[-–]\s?\d{1,3})?/gu;

// Book names the reference engine reads too short in running prose. In Russian
// "Откровения Иоанна 20:10" (Revelation) and "1-го послания Иоанна 3:16"
// (1 John) both match as the Gospel "Иоанна". Each rule: the book the engine
// gave, a test on the text just before the match, and the book it really is
// (a function of the regex match), or null to leave the reference unlinked.
const CONTEXT_FIXES = {
  ru: [
    { book: 43, before: /Откровени[еяию]\s+(?:св\.\s*|святого\s+)?(?:апостола\s+)?$/iu, to: () => 66 },
    { book: 43, before: /(?:^|[^\d])([123])\s*[-‐‑–]?\s*(?:го|е|ое|м|ом)?\s+послани[еяию]\s+(?:апостола\s+)?$/iu, to: (m) => 61 + Number(m[1]) },
    { book: 43, before: /послани[еяию]\s+(?:апостола\s+)?$/iu, to: () => null },
  ],
};

/** Apply CONTEXT_FIXES to one engine match; returns the book, or null to skip it. */
function fixBook(locale, m, textBefore, prev) {
  const rules = CONTEXT_FIXES[String(locale).split('-')[0]] || [];
  // A continuation (", 21:1-22:21") takes over its predecessor's correction.
  if (prev && prev.fixed && /^[\s,;]/.test(m.text) && m.book === prev.engineBook) return { book: prev.book, fixed: true };
  for (const r of rules) {
    if (m.book !== r.book) continue;
    const hit = r.before.exec(textBefore.slice(-40));
    if (hit) return { book: r.to(hit), fixed: true };
  }
  return { book: m.book, fixed: false };
}

function verseId(b, c, v) {
  return b * 1_000_000 + c * 1_000 + v;
}

function rangeIds(m, counts) {
  const startVerse = m.verse ?? 1;
  const endChapter = m.endChapter ?? m.chapter;
  let endVerse = m.endVerse ?? (m.verse ?? null);
  if (endVerse == null) endVerse = (counts[m.book] || [])[endChapter - 1] || 1;
  const start = verseId(m.book, m.chapter, startVerse);
  const end = verseId(m.book, endChapter, endVerse);
  return { start, end: end >= start ? end : start };
}


function inCounts(m, counts) {
  if (m.verse === 0 || m.endVerse === 0) return false;
  const chapters = counts[m.book] || [];
  const endC = m.endChapter ?? m.chapter;
  return !(m.chapter > chapters.length || (m.verse && m.verse > chapters[m.chapter - 1])
    || endC > chapters.length || (m.endVerse && m.endVerse > chapters[endC - 1]));
}

/** KJV-numbered references: checked against the KJV verse counts as they are. */
function kjvResolver(counts) {
  return { name: 'KJV', resolve: (m) => (inCounts(m, counts) ? rangeIds(m, counts) : null) };
}

/** Synodal-numbered references, mapped to KJV ids with the app's synodal-kjv.json. */
function synodalResolver(tablePath, counts) {
  const t = JSON.parse(fs.readFileSync(tablePath, 'utf8'));
  const syn = {};
  for (const [b, list] of Object.entries(t.synodalVerseCounts)) syn[Number(b)] = list;
  const group = new Map();
  for (const g of t.groups) for (const s of g.synodal) group.set(s, g.kjv.filter((k) => k % 1000));
  const dropped = new Set(t.synodalOnly || []);
  const first = (id) => (group.has(id) ? group.get(id)[0] : id);
  const last = (id) => (group.has(id) ? group.get(id)[group.get(id).length - 1] : id);
  return {
    name: 'Synodal',
    resolve(m) {
      const c = { ...syn };
      for (const b of Object.keys(counts)) if (!c[b]) c[b] = counts[b];
      if (!inCounts(m, c)) return null;
      const { start, end } = rangeIds(m, c);
      if (dropped.has(start) && dropped.has(end)) return null;
      const s = first(start);
      const e = last(end);
      if (s == null || e == null) return null;
      return { start: s, end: Math.max(e, s) };
    },
  };
}

/** Link references in the text segments of `html` that are not inside an <a>. */
const BARE_CUES = new Set([
  // pt / es
  'em', 'no', 'na', 'nos', 'nas', 'de', 'do', 'da', 'a', 'e', 'y', 'o', 'ou', 'en', 'el', 'del', 'al', 'ver', 'veja', 'vea', 'cf.', 'cf', 'comp.',
  'versículo', 'versículos', 'versiculo', 'versículos.', 'capítulo', 'capítulos', 'v.', 'vv.', 'cap.', 'também', 'también',
  // ru
  'в', 'во', 'и', 'с', 'со', 'см.', 'ст.', 'стт.', 'стих', 'стихе', 'стихи', 'стихах', 'стихам', 'cтихи', 'гл.', 'главе', 'также', 'тж.', 'ср.',
]);

// "<not a digit or colon>C:V[-V | -C:V]" with nothing digit-like after it.
const BARE_REF = /(^|[^\d:\p{L}.])(\d{1,3}):(\d{1,3})(?:\s?[-–]\s?(\d{1,3})(?::(\d{1,3}))?)?(?![\d:])/gu;

function linkHtml(html, engine, resolver, found, unresolved, locale, ctxBook) {
  const parts = html.split(/(<[^>]+>)/);
  let inAnchor = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.startsWith('<')) {
      if (/^<a\b/i.test(p)) inAnchor++;
      else if (/^<\/a>/i.test(p)) inAnchor = Math.max(0, inAnchor - 1);
      continue;
    }
    if (inAnchor || !p.trim()) continue;
    const matches = engine.scan(p).filter((m) => m.book >= 1 && m.book <= 66 && m.chapter >= 1);
    // A commentary entry citing its own book writes the bare "em 1:49" /
    // "в 2:20": link those to the entry's book (marked bare, no book fix-ups).
    if (ctxBook) {
      for (const b of p.matchAll(BARE_REF)) {
        const start = b.index + b[1].length;
        const end = b.index + b[0].length;
        if (matches.some((m) => start < m.end && end > m.start)) continue;
        // Only after punctuation or a cue word ("em", "в", "versículo", "ст."),
        // never after a word that may be a book name the engine did not know.
        const word = (/([\p{L}.]+)\s*$/u.exec(p.slice(0, start)) || [])[1];
        if (word && !BARE_CUES.has(word.toLowerCase())) continue;
        matches.push({ start, end, text: b[0].slice(b[1].length), book: ctxBook, chapter: Number(b[2]), verse: Number(b[3]),
          endChapter: b[5] ? Number(b[4]) : undefined, endVerse: b[5] ? Number(b[5]) : (b[4] ? Number(b[4]) : undefined), bare: true });
      }
      matches.sort((x, y) => x.start - y.start);
    }
    let out = '';
    let pos = 0;
    const covered = [];
    let prev = null;
    for (const raw of matches) {
      const f = raw.bare ? { book: raw.book, fixed: false } : fixBook(locale, raw, p.slice(0, raw.start), prev);
      prev = { ...f, engineBook: raw.book };
      if (f.book == null) {
        unresolved.push({ text: raw.text, reason: 'book name ambiguous in context (e.g. "послания Иоанна" without a number)' });
        covered.push([raw.start, raw.end]);
        continue;
      }
      const m = { ...raw, book: f.book };
      const r = resolver.resolve(m);
      if (!r) {
        unresolved.push({ text: m.text, reason: `outside the ${resolver.name} canon` });
        covered.push([m.start, m.end]);
        continue;
      }
      const { start, end } = r;
      const href = end !== start ? `#verse-${start}-${end}` : `#verse-${start}`;
      out += p.slice(pos, m.start) + `<a href="${href}" class="scripture-link">${p.slice(m.start, m.end)}</a>`;
      pos = m.end;
      covered.push([m.start, m.end]);
      found.push({ start, end, text: m.text, bare: !!m.bare });
    }
    out += p.slice(pos);
    // What looks like a reference in this segment but was not linked.
    for (const cand of p.matchAll(LOOKS_LIKE_REF)) {
      const s = cand.index;
      const e = s + cand[0].length;
      if (!covered.some(([a, b]) => s < b && e > a)) unresolved.push({ text: cand[0], reason: 'not recognised by the reference engine' });
    }
    parts[i] = out;
  }
  return parts.join('');
}

async function main() {
  const argv = process.argv.slice(2);
  const opt = { report: null, dryRun: false };
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--locale') opt.locale = argv[++i];
    else if (argv[i] === '--locale-file') opt.localeFile = argv[++i];
    else if (argv[i] === '--report') opt.report = argv[++i];
    else if (argv[i] === '--dry-run') opt.dryRun = true;
    else if (argv[i] === '--numbering') opt.numbering = argv[++i];
    else if (argv[i] === '--table') opt.table = argv[++i];
    else pos.push(argv[i]);
  }
  if (pos.length !== 1 || !opt.locale) {
    console.error('Usage: link-references.js MODULE.db --locale <tag> [--locale-file locale.json] [--numbering kjv|synodal --table synodal-kjv.json] [--report FILE] [--dry-run]');
    process.exit(2);
  }
  const dbPath = pos[0];
  const core = appCore();
  // A language the app does not ship yet (Hindi, task 0261): register its locale file first.
  if (opt.localeFile) core.registerReferenceLocale(JSON.parse(fs.readFileSync(opt.localeFile, 'utf8')));
  else await core.loadReferenceLocales([opt.locale]);
  const engine = core.referenceEngineFor(opt.locale);
  const counts = core.VERSE_COUNTS;
  let resolver = kjvResolver(counts);
  if (opt.numbering === 'synodal') {
    if (!opt.table) throw new Error('--numbering synodal needs --table synodal-kjv.json');
    resolver = synodalResolver(opt.table, counts);
  } else if (opt.numbering && opt.numbering !== 'kjv') throw new Error(`unknown numbering ${opt.numbering}`);

  const D = Database();
  const db = new D(dbPath, { readonly: opt.dryRun });
  const info = db.prepare('SELECT module_type, compression FROM module_info WHERE info_id = 1').get();
  const shape = TABLES[info.module_type];
  if (!shape) throw new Error(`module type ${info.module_type} has no linkable prose`);
  if (info.compression && info.compression !== 'none') throw new Error('compressed module: link before compressing');

  const report = { module: dbPath, locale: opt.locale, numbering: resolver.name, entries: 0, entries_changed: 0, links_added: 0, unresolved: [] };
  const extra = shape.table === 'commentary_entry' ? ', verse_id_start' : '';
  const rows = db.prepare(`SELECT ${shape.id} AS id, ${shape.columns.join(', ')}${extra} FROM ${shape.table}`).all();
  const nextSort = db.prepare('SELECT COALESCE(MAX(sort_order) + 1, 0) AS n FROM verse_link WHERE source_type = ? AND source_id = ?');
  const insert = db.prepare('INSERT INTO verse_link (source_type, source_id, verse_id_start, verse_id_end, link_type, sort_order, context) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const updates = [];
  for (const row of rows) {
    report.entries++;
    const found = [];
    const unresolved = [];
    const changed = {};
    for (const col of shape.columns) {
      const html = row[col];
      if (typeof html !== 'string' || !html) continue;
      const ctxBook = shape.table === 'commentary_entry' && row.verse_id_start ? Math.floor(row.verse_id_start / 1e6) : null;
      const linked = linkHtml(html, engine, resolver, found, unresolved, opt.locale, ctxBook);
      if (linked !== html) changed[col] = linked;
    }
    for (const u of unresolved) report.unresolved.push({ entry: row.id, ...u });
    if (found.length) updates.push({ id: row.id, changed, found });
  }
  if (!opt.dryRun) {
    db.transaction(() => {
      for (const u of updates) {
        const cols = Object.keys(u.changed);
        if (cols.length) {
          db.prepare(`UPDATE ${shape.table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE ${shape.id} = ?`)
            .run(...cols.map((c) => u.changed[c]), u.id);
        }
        let n = nextSort.get(shape.sourceType, u.id).n;
        for (const f of u.found) insert.run(shape.sourceType, u.id, f.start, f.end, 'reference', n++, null);
      }
    })();
  }
  report.entries_changed = updates.length;
  report.links_added = updates.reduce((n, u) => n + u.found.length, 0);
  report.same_book_links = updates.reduce((n, u) => n + u.found.filter((f) => f.bare).length, 0);
  db.close();

  if (!opt.dryRun) {
    const sql = openSql(dbPath, { readonly: false, fileMustExist: true });
    const digest = core.computeContentSha256(sql, info.module_type, core.resolveModuleCodec(sql, core.nodeCodecRegistry()));
    sql.execute('UPDATE module_info SET content_sha256 = ? WHERE info_id = 1', [digest]);
    sql.close();
  }
  report.unresolved_count = report.unresolved.length;
  if (opt.report) fs.writeFileSync(opt.report, JSON.stringify(report, null, 1) + '\n');
  console.log(`link-references: ${report.entries} entries, ${report.entries_changed} changed, ${report.links_added} links added, ${report.unresolved.length} unresolved reference-like strings`);
}

main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
