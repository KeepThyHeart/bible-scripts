#!/usr/bin/env python3
"""Re-divide verses that a source stored under the wrong KJV verse ids, using
the Strong's numbers both texts carry.

Some Strong's-tagged SWORD modules declare KJV versification but keep their
own tradition's chapter divisions in a few places. eBible's spaRV1909eb is the
case that prompted this: Reina-Valera starts Job 39 at KJV 38:39, so KJV
38:39-41 are empty, every verse of Job 39 sits 3 ids early, and the verses
that overflow the KJV chapter are folded into its last verse (39:30 holds RV
39:30-35 with no verse marks left). The same happens at 17 other chapter
ends. libsword cannot see it (the .conf says KJV), and no verse map can fix it
because the verse boundaries are gone from the source.

Strong's numbers are keyed to the Hebrew/Greek words, so they are the same
evidence in any language. For each affected region (problem chapters plus
their neighbours) the words of the module are re-cut into the region's KJV
verses by dynamic programming: the cut that minimises the Strong's symmetric
difference against the reference KJV, with a small bonus for keeping an
existing boundary and for cutting after sentence punctuation. Text order is
never changed and no word is added or dropped: only where verses begin.
Interlinear rows move with their words. A region is rewritten only when its
Strong's agreement with the reference improves.

  realign-by-strongs.py MODULE.db --reference bible_kjv.db [--report FILE] [--dry-run]
      [--chapters 18:38-41,4:12-13]   (default: detect)

Detection: a chapter is a problem when it has KJV verses missing, a mean
per-verse Strong's Jaccard against the reference below 0.5, or 3+ verses that
agree better with a neighbouring KJV verse (+-1..2) than with their own.
content_sha256 is recomputed (via ../verify/swordcheck.py).
"""
import argparse
import collections
import json
import os
import re
import sqlite3
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'verify'))

STRONG = re.compile(r'^([GH])0*(\d+)')
END_PUNCT = re.compile(r'[.;:?!»"”’)]$')


def strong_key(s):
    m = STRONG.match(s or '')
    return f'{m.group(1)}{int(m.group(2))}' if m else None


def load_reference(path):
    con = sqlite3.connect(path)
    ref = collections.defaultdict(list)
    for vid, s in con.execute('SELECT verse_id, strongs_number FROM interlinear_word ORDER BY verse_id, word_position_start'):
        k = strong_key(s)
        if k:
            ref[vid].append(k)
    con.close()
    return ref


def jaccard(a, b):
    a, b = set(a), set(b)
    return len(a & b) / len(a | b) if a | b else 0.0


class Module:
    def __init__(self, path, counts):
        self.con = sqlite3.connect(path)
        self.con.row_factory = sqlite3.Row
        self.counts = counts
        self.verses = {r['verse_id']: dict(r) for r in self.con.execute('SELECT * FROM bible_verse')}
        self.inter = collections.defaultdict(list)
        for r in self.con.execute('SELECT * FROM interlinear_word ORDER BY interlinear_id'):
            self.inter[r['verse_id']].append(dict(r))

    def strongs(self, vid):
        return [k for k in (strong_key(r['strongs_number']) for r in self.inter.get(vid, [])) if k]


def kjv_counts(path):
    with open(path, encoding='utf-8') as fh:
        data = json.load(fh)
    return {b['book_number']: b['verse_counts'] for b in data['books']}


def chapter_ids(counts, book, chapter):
    return [book * 1_000_000 + chapter * 1_000 + v for v in range(1, counts[book][chapter - 1] + 1)]


def detect(mod, ref, counts):
    problems = set()
    for book, chs in counts.items():
        for c in range(1, len(chs) + 1):
            ids = chapter_ids(counts, book, c)
            if any(i not in mod.verses for i in ids):
                problems.add((book, c))
                continue
            js = [jaccard(mod.strongs(i), ref.get(i, [])) for i in ids]
            tagged = [i for i in ids if len(set(mod.strongs(i))) >= 3]
            if not tagged:
                continue
            mean = sum(js) / len(js)
            better = 0
            for i in tagged:
                own = jaccard(mod.strongs(i), ref.get(i, []))
                if own < 0.25 and max(jaccard(mod.strongs(i), ref.get(i + d, [])) for d in (-2, -1, 1, 2)) > own + 0.25:
                    better += 1
            if mean < 0.5 or better >= 3:
                problems.add((book, c))
    regions = []
    for book, c in sorted(problems):
        lo, hi = max(1, c - 1), min(len(counts[book]), c + 1)
        if regions and regions[-1][0] == book and regions[-1][2] >= lo - 1:
            regions[-1][2] = max(regions[-1][2], hi)
        else:
            regions.append([book, lo, hi])
    return [tuple(r) for r in regions]


def region_units(mod, ids):
    """Words of the region in order: (text, strongs list, original verse id, index in verse, interlinear rows starting here)."""
    units = []
    for vid in ids:
        v = mod.verses.get(vid)
        if not v or not (v['text'] or '').strip():
            continue
        words = v['text'].split(' ')
        starts = collections.defaultdict(list)
        for r in mod.inter.get(vid, []):
            starts[min(r['word_position_start'], len(words) - 1)].append(r)
        for wi, w in enumerate(words):
            ks = [k for k in (strong_key(r['strongs_number']) for r in starts.get(wi, [])) if k]
            units.append({'w': w, 's': ks, 'vid': vid, 'wi': wi, 'rows': starts.get(wi, [])})
    return units


def segment(units, targets, ref, keep_bonus=1.5, punct_bonus=0.5, max_len=None):
    """DP: cut units into len(targets) consecutive (possibly empty) segments."""
    n, k = len(units), len(targets)
    if max_len is None:
        max_len = max(60, 4 * max((len(ref.get(t, [])) for t in targets), default=10) + 20)
    NEG = float('-inf')
    # dp[t][j]: best score with the first t targets covering units[:j]
    dp = [[NEG] * (n + 1) for _ in range(k + 1)]
    back = [[0] * (n + 1) for _ in range(k + 1)]
    dp[0][0] = 0.0
    boundary_bonus = [0.0] * (n + 1)
    for j in range(1, n):
        if units[j]['wi'] == 0:
            boundary_bonus[j] += keep_bonus
        if END_PUNCT.search(units[j - 1]['w']):
            boundary_bonus[j] += punct_bonus
    for t in range(1, k + 1):
        kc = collections.Counter(ref.get(targets[t - 1], []))
        klen = sum(kc.values())
        prev, cur, bk = dp[t - 1], dp[t], back[t]
        for j in range(0, n + 1):
            # empty segment
            best, arg = (prev[j] - klen if prev[j] > NEG else NEG), j
            seg = collections.Counter()
            inter = 0
            slen = 0
            for i in range(j - 1, max(-1, j - 1 - max_len), -1):
                for s in units[i]['s']:
                    if seg[s] < kc.get(s, 0):
                        inter += 1
                    seg[s] += 1
                    slen += 1
                if prev[i] == NEG:
                    continue
                score = prev[i] + 2 * inter - slen - klen + (boundary_bonus[i] if i > 0 else 0)
                if score > best:
                    best, arg = score, i
            cur[j], bk[j] = best, arg
    if dp[k][n] == NEG:
        return None
    cuts = [n]
    j = n
    for t in range(k, 0, -1):
        j = back[t][j]
        cuts.append(j)
    cuts.reverse()
    return cuts


def agreement(groups, targets, ref):
    return sum(jaccard(g, ref.get(t, [])) for g, t in zip(groups, targets))


def realign(mod, ref, regions, dry_run):
    report = []
    for book, lo, hi in regions:
        targets = [i for c in range(lo, hi + 1) for i in chapter_ids(mod.counts, book, c)]
        units = region_units(mod, targets)
        before = agreement([mod.strongs(t) for t in targets], targets, ref)
        cuts = segment(units, targets, ref)
        entry = {'region': f'{book}:{lo}-{hi}', 'kjv_verses': len(targets), 'words': len(units), 'agreement_before': round(before, 2)}
        if cuts is None:
            entry['result'] = 'no segmentation found; left unchanged'
            report.append(entry)
            continue
        segs = [units[cuts[t]:cuts[t + 1]] for t in range(len(targets))]
        after = agreement([[s for u in seg for s in u['s']] for seg in segs], targets, ref)
        entry['agreement_after'] = round(after, 2)
        moved = []
        for t, seg in zip(targets, segs):
            old = (mod.verses.get(t) or {}).get('text') or ''
            new = ' '.join(u['w'] for u in seg)
            if old != new:
                moved.append({'verse': t, 'before': old[:80], 'after': new[:80], 'from': sorted({u['vid'] for u in seg})})
        entry['verses_changed'] = len(moved)
        entry['changes'] = moved
        entry['empty_after'] = [t for t, seg in zip(targets, segs) if not seg]
        if after <= before + 0.5 or not moved:
            entry['result'] = 'not improved; left unchanged'
            report.append(entry)
            continue
        entry['result'] = 'rewritten'
        report.append(entry)
        if dry_run:
            continue
        write_region(mod, targets, segs)
    return report


def write_region(mod, targets, segs):
    cur = mod.con.cursor()
    old_rows = {}
    for t in targets:
        old_rows[t] = mod.verses.get(t)
    for t in targets:
        cur.execute('DELETE FROM interlinear_word WHERE verse_id = ?', (t,))
        cur.execute('DELETE FROM bible_verse WHERE verse_id = ?', (t,))
    cols = [c[1] for c in cur.execute('PRAGMA table_info(bible_verse)')]
    icols = [c[1] for c in cur.execute('PRAGMA table_info(interlinear_word)') if c[1] != 'interlinear_id']
    for t, seg in zip(targets, segs):
        if not seg:
            continue
        text = ' '.join(u['w'] for u in seg)
        first = seg[0]
        src = old_rows.get(first['vid']) or {}
        fmt = None
        if first['wi'] == 0 and src.get('formatting'):
            try:
                f = json.loads(src['formatting'])
                block = f.get('block') or {}
                keep = {k: v for k, v in block.items() if k in ('paragraph_start', 'heading', 'heading_kind')}
                if keep:
                    fmt = json.dumps({'v': 1, 'block': keep}, ensure_ascii=False, separators=(',', ':'))
            except ValueError:
                pass
        row = {c: None for c in cols}
        row.update({k: v for k, v in (old_rows.get(t) or src).items() if k in cols})
        row.update({'verse_id': t, 'text': text, 'formatting': fmt})
        cur.execute(f'INSERT INTO bible_verse ({",".join(cols)}) VALUES ({",".join("?" * len(cols))})', [row[c] for c in cols])
        for pos, u in enumerate(seg):
            for r in u['rows']:
                width = r['word_position_end'] - r['word_position_start']
                nr = dict(r)
                nr.update({'verse_id': t, 'word_position_start': pos, 'word_position_end': min(pos + width, len(seg) - 1)})
                cur.execute(f'INSERT INTO interlinear_word ({",".join(icols)}) VALUES ({",".join("?" * len(icols))})', [nr[c] for c in icols])
    mod.con.commit()


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('module')
    ap.add_argument('--reference', required=True, help='a KJV module with interlinear_word (the published bible_kjv.db)')
    ap.add_argument('--counts', default=os.path.join(HERE, '..', '..', '..', '..', 'scripts', 'data', 'kjv-versification.json'))
    ap.add_argument('--chapters', help='book:lo-hi[,..] regions instead of detection')
    ap.add_argument('--report')
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args(argv)
    counts = kjv_counts(a.counts)
    ref = load_reference(a.reference)
    mod = Module(a.module, counts)
    if a.chapters:
        regions = []
        for part in a.chapters.split(','):
            b, rng = part.split(':')
            lo, _, hi = rng.partition('-')
            regions.append((int(b), int(lo), int(hi or lo)))
    else:
        regions = detect(mod, ref, counts)
    report = realign(mod, ref, regions, a.dry_run)
    rewritten = [r for r in report if r['result'] == 'rewritten']
    if rewritten and not a.dry_run:
        meta = json.loads(mod.con.execute('SELECT metadata FROM module_info WHERE info_id = 1').fetchone()[0] or '{}')
        meta['verse_realignment'] = {
            'method': 'realign-by-strongs.py: verse boundaries re-cut against KJV Strong\'s numbers; text order unchanged',
            'regions': [r['region'] for r in rewritten],
            'verses_changed': sum(r['verses_changed'] for r in rewritten),
        }
        mod.con.execute('UPDATE module_info SET metadata = ? WHERE info_id = 1', (json.dumps(meta, ensure_ascii=False),))
        mod.con.commit()
        mod.con.execute('VACUUM')
        mod.con.close()
        import swordcheck
        digest = swordcheck.compute_content_sha256(a.module, 'bible')
        con = sqlite3.connect(a.module)
        con.execute('UPDATE module_info SET content_sha256 = ? WHERE info_id = 1', (digest,))
        con.commit()
        con.close()
    else:
        mod.con.close()
    if a.report:
        with open(a.report, 'w', encoding='utf-8') as fh:
            json.dump({'module': a.module, 'regions': report}, fh, ensure_ascii=False, indent=1)
    for r in report:
        print(f"{r['region']}: {r['result']} (agreement {r['agreement_before']} -> {r.get('agreement_after')}, "
              f"{r.get('verses_changed', 0)} verses changed, empty after: {len(r.get('empty_after', []))})")
    return 0


if __name__ == '__main__':
    sys.exit(main())
