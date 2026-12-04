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
 * References are taken as KJV-numbered (the format's only numbering). A
 * source written in another numbering needs mapping first; none in wave 1 is.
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


/** Link references in the text segments of `html` that are not inside an <a>. */
function linkHtml(html, engine, counts, found, unresolved) {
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
    let out = '';
    let pos = 0;
    const covered = [];
    for (const m of matches) {
      const chapters = counts[m.book] || [];
      if (m.chapter > chapters.length || (m.verse && m.verse > chapters[m.chapter - 1])) {
        unresolved.push({ text: m.text, reason: 'outside the KJV canon' });
        continue;
      }
      const { start, end } = rangeIds(m, counts);
      const href = end !== start ? `#verse-${start}-${end}` : `#verse-${start}`;
      out += p.slice(pos, m.start) + `<a href="${href}" class="scripture-link">${p.slice(m.start, m.end)}</a>`;
      pos = m.end;
      covered.push([m.start, m.end]);
      found.push({ start, end, text: m.text });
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
    else if (argv[i] === '--report') opt.report = argv[++i];
    else if (argv[i] === '--dry-run') opt.dryRun = true;
    else pos.push(argv[i]);
  }
  if (pos.length !== 1 || !opt.locale) {
    console.error('Usage: link-references.js MODULE.db --locale <tag> [--report FILE] [--dry-run]');
    process.exit(2);
  }
  const dbPath = pos[0];
  const core = appCore();
  await core.loadReferenceLocales([opt.locale]);
  const engine = core.referenceEngineFor(opt.locale);
  const counts = core.VERSE_COUNTS;

  const D = Database();
  const db = new D(dbPath, { readonly: opt.dryRun });
  const info = db.prepare('SELECT module_type, compression FROM module_info WHERE info_id = 1').get();
  const shape = TABLES[info.module_type];
  if (!shape) throw new Error(`module type ${info.module_type} has no linkable prose`);
  if (info.compression && info.compression !== 'none') throw new Error('compressed module: link before compressing');

  const report = { module: dbPath, locale: opt.locale, entries: 0, entries_changed: 0, links_added: 0, unresolved: [] };
  const rows = db.prepare(`SELECT ${shape.id} AS id, ${shape.columns.join(', ')} FROM ${shape.table}`).all();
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
      const linked = linkHtml(html, engine, counts, found, unresolved);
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
  db.close();

  if (!opt.dryRun && report.links_added) {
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
