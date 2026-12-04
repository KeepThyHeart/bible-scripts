#!/usr/bin/env python3
"""Remap a source-numbered Bible module to KJV verse ids with a versification table.

The table is the app's own (`packages/core/src/Data/Versification/synodal-kjv.json`
in the Bible repo), read from a Bible checkout so the converter and the app can
never disagree. Do not keep a copy of it in this repo.

Pipeline (Russian Synodal):

    sword2bible -i RusSynodal.zip -o src.db --source-numbering     # Synodal ids, verse 0 kept
    remap-versification.py remap --table $BIBLE_REPO/packages/core/src/Data/Versification/synodal-kjv.json \\
        --display-versification synodal src.db bible_rst.db --report remap.json
    sword2bible -i RusSynodal.zip -o sword.db                        # libsword's own Synodal->KJV map
    remap-versification.py crosscheck bible_rst.db sword.db --report crosscheck.json

Rules (task 0245 spec, item 4, and the table's own `conventions`):
- A verse in no group keeps its id.
- Several source verses -> one KJV verse: texts joined with one space in source
  order (formatting offsets shifted, Strong's positions shifted).
- One source verse -> several KJV verses: the whole text goes on the first KJV
  verse; the others get no row (as SWORD linked verses are stored once). The
  source marks no split, so nothing is split. Every case is reported.
- KJV verse 0 is a title: its text becomes `block.heading` of KJV verse 1 with
  `heading_kind: "psalm_title"`, like the KJV module's Psalm titles.
- A source verse 0 (a chapter title the table does not list) goes in front of
  wherever the source chapter's verse 1 goes: the KJV chapter title when that is
  KJV verse 1 or a title, otherwise a prefix of that verse's text. This rule is
  reported separately, because the table does not state it.
- One source verse -> a KJV title plus verse 1: stored on verse 1 (no split).
- `synodalOnly` and `omitted` (deuterocanonical) source verses are dropped and
  reported with their text.
- Remapped verses record their source numbering in `formatting.source_verses`,
  as sword2bible does for libsword-mapped verses.
"""
import argparse
import json
import os
import shutil
import sqlite3
import sys
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'verify'))


def split_id(vid):
    return vid // 1_000_000, (vid // 1_000) % 1_000, vid % 1_000


def make_id(b, c, v):
    return b * 1_000_000 + c * 1_000 + v


def fmt_ref(vid):
    b, c, v = split_id(vid)
    return f'{b}:{c}:{v}'


def words(text):
    return len(text.split())


def load_table(path):
    with open(path, encoding='utf-8') as f:
        t = json.load(f)
    by_src = {}
    for i, g in enumerate(t['groups']):
        for s in g['synodal']:
            if s in by_src:
                raise ValueError(f'source verse {s} is in two groups')
            by_src[s] = i
    omitted = set()
    for ranges in t.get('omitted', {}).values():
        for lo, hi in ranges:
            for vid in range(lo, hi + 1):
                omitted.add(vid)
    return t, by_src, set(t.get('synodalOnly', [])), omitted


def shift_formatting(f, offset):
    """Copy of a formatting record with every word offset moved by `offset`."""
    out = json.loads(json.dumps(f))
    for s in out.get('spans', []) or []:
        for k in ('start', 'end'):
            if k in s:
                s[k] += offset
    blk = out.get('block') or {}
    for ln in blk.get('lines', []) or []:
        ln['start'] += offset
        ln['end'] += offset
    for sv in out.get('source_verses', []) or []:
        for k in ('start', 'end'):
            if k in sv:
                sv[k] += offset
    return out


def merge_rows(parts):
    """Join (text, formatting, interlinear) parts in order into one verse."""
    texts, spans, lines, srcv, inter = [], [], [], [], []
    block = {}
    offset = 0
    for p in parts:
        f = shift_formatting(p['formatting'], offset)
        if not texts:
            block = dict(f.get('block') or {})
            block.pop('lines', None)
        elif not block.get('heading') and (f.get('block') or {}).get('heading'):
            block['heading'] = f['block']['heading']
            if f['block'].get('heading_kind'):
                block['heading_kind'] = f['block']['heading_kind']
        spans += f.get('spans', []) or []
        lines += (f.get('block') or {}).get('lines', []) or []
        srcv += f.get('source_verses', []) or []
        for w in p['interlinear']:
            w = dict(w)
            w['word_position_start'] += offset
            if w.get('word_position_end') is not None:
                w['word_position_end'] += offset
            inter.append(w)
        texts.append(p['text'])
        offset += words(p['text'])
    text = ' '.join(texts)
    if lines:
        # block.lines must cover every word: give prose parts a level-1 line.
        covered = []
        off = 0
        for p in parts:
            n = words(p['text'])
            own = [ln for ln in lines if off <= ln['start'] < off + n]
            covered += own if own else [{'start': off, 'end': off + n - 1, 'level': 1}]
            off += n
        block['lines'] = sorted(covered, key=lambda x: x['start'])
    f = {'v': 1}
    if block:
        f['block'] = block
    if spans:
        f['spans'] = spans
    if srcv:
        f['source_verses'] = srcv
    return text, f, inter


def read_source(db):
    con = sqlite3.connect(db)
    con.row_factory = sqlite3.Row
    rows = {}
    for r in con.execute('SELECT verse_id, text, formatting, metadata FROM bible_verse ORDER BY verse_id'):
        rows[r['verse_id']] = {
            'text': r['text'],
            'formatting': json.loads(r['formatting']) if r['formatting'] else {'v': 1},
            'metadata': r['metadata'],
            'interlinear': [],
        }
    has_inter = con.execute("SELECT 1 FROM sqlite_master WHERE name='interlinear_word'").fetchone()
    inter_cols = []
    if has_inter:
        inter_cols = [c[1] for c in con.execute('PRAGMA table_info(interlinear_word)')]
        for r in con.execute('SELECT * FROM interlinear_word ORDER BY verse_id, word_position_start'):
            d = dict(r)
            if d['verse_id'] in rows:
                rows[d['verse_id']]['interlinear'].append(d)
    con.close()
    return rows, inter_cols


def plan(rows, table, by_src, synodal_only, omitted):
    """Decide where every source verse goes. Returns (targets, report)."""
    groups = table['groups']
    report = {
        'joined': [], 'spread': [], 'titles_to_heading': [], 'title_rule': [],
        'dropped_synodal_only': [], 'dropped_omitted': [], 'dropped_no_kjv_verse': [],
        'moved': 0, 'unchanged': 0,
    }
    # target kjv id -> list of source ids (in source order)
    targets = {}

    def add(kjv, src):
        targets.setdefault(kjv, []).append(src)

    def first_kjv_of(src):
        if src in by_src:
            return groups[by_src[src]]['kjv'][0]
        return src

    for src in sorted(rows):
        b, c, v = split_id(src)
        if src in synodal_only:
            report['dropped_synodal_only'].append({'source': src, 'text': rows[src]['text']})
            continue
        if src in omitted:
            report['dropped_omitted'].append({'source': src, 'text': rows[src]['text']})
            continue
        if src in by_src:
            g = groups[by_src[src]]
            kjv = g['kjv'][0]
            if len(g['kjv']) > 1:
                # A title plus verse 1 (Synodal Ps 22:1 -> KJV Ps 23 title + 23:1): the
                # source does not mark where the title ends, so the text is stored on
                # the first real verse rather than turned into a heading.
                if kjv % 1000 == 0:
                    kjv = g['kjv'][1]
                if src == g['synodal'][0]:
                    report['spread'].append({'source': g['synodal'], 'kjv': g['kjv'], 'stored_on': kjv})
            if len(g['synodal']) > 1 and src == g['synodal'][0]:
                report['joined'].append({'source': g['synodal'], 'kjv': g['kjv']})
            add(kjv, src)
            continue
        if v == 0:
            # A source title the table does not list: it goes in front of wherever
            # the chapter's verse 1 goes. Verse 1 -> KJV verse 1: the title becomes
            # that chapter's psalm_title heading. Verse 1 -> a KJV title: joined into
            # it. Verse 1 -> mid-chapter (Synodal Ps 147:1 = KJV 147:12): prefixed to
            # that verse's text.
            k1 = first_kjv_of(make_id(b, c, 1))
            kb, kc, kv = split_id(k1)
            kjv = make_id(kb, kc, 0) if kv <= 1 else k1
            report['title_rule'].append({'source': src, 'stored_as': 'title' if kjv % 1000 == 0 else 'prefix',
                                         'kjv_verse': kjv if kjv % 1000 else kjv + 1,
                                         'verse1_maps_to': k1, 'text': rows[src]['text']})
            add(kjv, src)
            continue
        add(src, src)

    # Order each target's sources by source order (verse 0 before verse 1 etc.)
    for k in targets:
        targets[k].sort()
    return targets, report


def remap(args):
    table, by_src, synodal_only, omitted = load_table(args.table)
    rows, inter_cols = read_source(args.src)
    targets, report = plan(rows, table, by_src, synodal_only, omitted)

    kjv_counts = None
    if args.kjv_counts:
        with open(args.kjv_counts, encoding='utf-8') as f:
            kjv_counts = json.load(f)
        if 'books' in kjv_counts:  # scripts/data/kjv-versification.json
            kjv_counts = {str(b['book_number']): b['verse_counts'] for b in kjv_counts['books']}

    out_rows = {}
    titles = {}
    for kjv, srcs in sorted(targets.items()):
        parts = [rows[s] for s in srcs]
        text, f, inter = merge_rows(parts)
        moved = any(s != kjv for s in srcs)
        if moved:
            report['moved'] += len(srcs)
            sv = [] if kjv % 1000 == 0 else list(f.get('source_verses', []))
            off = 0
            for s in srcs:
                n = words(rows[s]['text'])
                _, sc, svv = split_id(s)
                rec = {'verse': svv, 'start': off, 'end': off + n - 1}
                if sc != split_id(kjv)[1]:
                    rec['chapter'] = sc
                if s != kjv:
                    sv.append(rec)
                off += n
            if sv:
                f['source_verses'] = sv
        else:
            report['unchanged'] += 1
        if kjv % 1000 == 0:
            titles[kjv + 1] = {'text': text, 'sources': srcs}
            report['titles_to_heading'].append({'source': srcs, 'kjv_verse': kjv + 1, 'heading': text})
            continue
        out_rows[kjv] = {'text': text, 'formatting': f, 'interlinear': inter,
                         'metadata': parts[0]['metadata']}

    for vid, t in titles.items():
        if vid not in out_rows:
            report.setdefault('title_without_verse', []).append({'kjv_verse': vid, 'heading': t['text']})
            continue
        f = out_rows[vid]['formatting']
        blk = f.setdefault('block', {})
        if blk.get('heading'):
            report.setdefault('heading_collisions', []).append(
                {'kjv_verse': vid, 'title': t['text'], 'existing_heading': blk['heading']})
            blk['heading'] = t['text'] + ' ' + blk['heading']
        else:
            blk['heading'] = t['text']
        blk['heading_kind'] = 'psalm_title'
        # Re-order block keys like sword2bible (paragraph_start, lines, heading).
        f['block'] = {k: blk[k] for k in ('paragraph_start', 'lines', 'heading', 'heading_kind') if k in blk}

    if kjv_counts:
        for vid in list(out_rows):
            b, c, v = split_id(vid)
            counts = kjv_counts.get(str(b))
            if not counts or c > len(counts) or v > counts[c - 1]:
                report['dropped_no_kjv_verse'].append({'kjv': vid, 'text': out_rows[vid]['text']})
                del out_rows[vid]

    for vid, r in out_rows.items():
        r['text'] = unicodedata.normalize('NFC', r['text'])

    # Write the output: a copy of the source with bible_verse rebuilt.
    if os.path.exists(args.out):
        os.remove(args.out)
    src_con = sqlite3.connect(args.src)
    out_con = sqlite3.connect(args.out)
    src_con.backup(out_con)
    src_con.close()
    out_con.execute('DELETE FROM bible_verse')
    if inter_cols:
        out_con.execute('DELETE FROM interlinear_word')
    for vid in sorted(out_rows):
        r = out_rows[vid]
        f = r['formatting']
        fjson = None if f == {'v': 1} else json.dumps(f, ensure_ascii=False, separators=(',', ':'))
        out_con.execute('INSERT INTO bible_verse (verse_id, text, formatting, word_count, metadata) VALUES (?,?,?,?,?)',
                        (vid, r['text'], fjson, words(r['text']), r['metadata']))
        for w in r['interlinear']:
            w = dict(w)
            w['verse_id'] = vid
            w.pop('interlinear_id', None)
            cols = [c for c in w if c in inter_cols]
            out_con.execute(f'INSERT INTO interlinear_word ({",".join(cols)}) VALUES ({",".join("?" * len(cols))})',
                            [w[c] for c in cols])
    out_con.commit()

    from swordcheck import compute_content_sha256  # noqa: E402
    meta = json.loads(out_con.execute('SELECT metadata FROM module_info').fetchone()[0] or '{}')
    meta.pop('intermediate_source_numbering', None)
    if args.display_versification:
        meta['display_versification'] = args.display_versification
    meta['versification_remap'] = {
        'table': os.path.basename(args.table),
        'table_source': table.get('source', {}),
        'tool': 'tools/import/sword/bible/remap-versification.py',
        'joined_groups': len(report['joined']),
        'spread_groups': len(report['spread']),
        'titles_to_heading': len(report['titles_to_heading']),
        'dropped_synodal_only': len(report['dropped_synodal_only']),
        'dropped_omitted': len(report['dropped_omitted']),
    }
    out_con.execute("UPDATE module_info SET metadata = ?, versification = 'kjv-english' WHERE info_id = 1",
                    (json.dumps(meta, ensure_ascii=False, separators=(',', ':')),))
    out_con.commit()
    out_con.execute('VACUUM')
    out_con.close()
    digest = compute_content_sha256(args.out, 'bible')
    out_con = sqlite3.connect(args.out)
    out_con.execute('UPDATE module_info SET content_sha256 = ? WHERE info_id = 1', (digest,))
    out_con.commit()
    out_con.close()

    report['verses_written'] = len(out_rows)
    report['source_verses'] = len(rows)
    if args.report:
        with open(args.report, 'w', encoding='utf-8') as f:
            json.dump(report, f, ensure_ascii=False, indent=1)
    print(f"remap: {len(rows)} source verses -> {len(out_rows)} KJV verses; "
          f"joined {len(report['joined'])}, spread {len(report['spread'])}, "
          f"titles {len(report['titles_to_heading'])} (by title rule {len(report['title_rule'])}), "
          f"dropped synodalOnly {len(report['dropped_synodal_only'])}, omitted {len(report['dropped_omitted'])}, "
          f"no KJV verse {len(report['dropped_no_kjv_verse'])}")
    return 0


def norm(s):
    return ' '.join(unicodedata.normalize('NFC', s or '').split())


def crosscheck(args):
    """Diff the table-driven module against libsword's own Synodal->KJV conversion.

    libsword's path (sword2bible without --source-numbering) folds a Psalm title
    into the text of verse 1 instead of a heading and does not read verse 0, so a
    table verse is compared as `psalm_title heading + text` against libsword's text.
    """
    def load(db):
        con = sqlite3.connect(db)
        out = {}
        for vid, text, f in con.execute('SELECT verse_id, text, formatting FROM bible_verse'):
            f = json.loads(f) if f else {}
            blk = f.get('block') or {}
            out[vid] = (text, blk.get('heading') if blk.get('heading_kind') == 'psalm_title' else None)
        con.close()
        return out

    table = load(args.table_db)
    sword = load(args.sword_db)
    res = {'only_in_table': [], 'only_in_sword': [], 'text_differs': [], 'title_placement_only': 0, 'equal': 0}
    for vid in sorted(set(table) | set(sword)):
        if vid not in sword:
            res['only_in_table'].append({'verse': vid, 'text': table[vid][0]})
            continue
        if vid not in table:
            res['only_in_sword'].append({'verse': vid, 'text': sword[vid][0]})
            continue
        t_text, t_title = table[vid]
        s_text = sword[vid][0]
        if norm(t_text) == norm(s_text):
            res['equal'] += 1
        elif t_title and norm(t_title + ' ' + t_text) == norm(s_text):
            res['title_placement_only'] += 1
        else:
            res['text_differs'].append({'verse': vid, 'table': (t_title + ' | ' if t_title else '') + t_text,
                                        'sword': s_text})
    if args.report:
        with open(args.report, 'w', encoding='utf-8') as f:
            json.dump(res, f, ensure_ascii=False, indent=1)
    print(f"crosscheck: equal {res['equal']}, title placement only {res['title_placement_only']}, "
          f"text differs {len(res['text_differs'])}, only in table {len(res['only_in_table'])}, "
          f"only in libsword {len(res['only_in_sword'])}")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    sub = ap.add_subparsers(dest='cmd', required=True)
    r = sub.add_parser('remap', help='source-numbered db -> KJV-numbered db')
    r.add_argument('--table', required=True, help="the app's versification table (synodal-kjv.json)")
    r.add_argument('--display-versification', help='value for metadata.display_versification (e.g. synodal)')
    r.add_argument('--kjv-counts', default=os.path.join(HERE, '..', '..', '..', '..', 'scripts', 'data', 'kjv-versification.json'),
                   help='KJV verse counts (default scripts/data/kjv-versification.json); ids outside it are dropped and reported')
    r.add_argument('--report', help='write the remap report (JSON) here')
    r.add_argument('src')
    r.add_argument('out')
    c = sub.add_parser('crosscheck', help="diff a remapped db against libsword's own mapping")
    c.add_argument('table_db')
    c.add_argument('sword_db')
    c.add_argument('--report')
    a = ap.parse_args(argv)
    return remap(a) if a.cmd == 'remap' else crosscheck(a)


if __name__ == '__main__':
    sys.exit(main())
