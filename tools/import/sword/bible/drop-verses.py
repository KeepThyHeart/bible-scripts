#!/usr/bin/env python3
"""Remove verse rows that hold source junk instead of Scripture text.

    drop-verses.py MODULE.db --verse 10017005 [--verse ...] --why "TEXT" [--expect TEXT]

Some SWORD modules carry stray non-text in a verse slot, for example PorNVA's
2 Samuel 17:5-7, which hold only the paragraph heading "Capítulo 15" because
the translation's own text lacks those verses (task 0245). The row is deleted,
with its interlinear words and verse links, and recorded in
`metadata.dropped_verses`; `content_sha256` is recomputed.

`--expect` guards against dropping real text after an upstream update: every
row named must equal it (after trimming), or nothing is changed.
"""

import argparse
import json
import os
import sqlite3
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'verify'))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('module')
    ap.add_argument('--verse', type=int, action='append', required=True)
    ap.add_argument('--why', required=True)
    ap.add_argument('--expect', help='the exact (trimmed) text every dropped row must hold')
    a = ap.parse_args(argv)
    con = sqlite3.connect(a.module)
    tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
    rows = {vid: text for vid, text in con.execute(
        'SELECT verse_id, text FROM bible_verse WHERE verse_id IN (%s)' % ','.join('?' * len(a.verse)), a.verse)}
    if a.expect is not None:
        bad = {v: t for v, t in rows.items() if (t or '').strip() != a.expect}
        if bad:
            sys.exit('drop-verses: refusing, these rows do not hold %r: %s' % (a.expect, json.dumps(bad, ensure_ascii=False)))
    for vid in rows:
        con.execute('DELETE FROM bible_verse WHERE verse_id = ?', (vid,))
        if 'interlinear_word' in tables:
            con.execute('DELETE FROM interlinear_word WHERE verse_id = ?', (vid,))
        if 'verse_link' in tables:
            con.execute('DELETE FROM verse_link WHERE verse_id_start = ? AND verse_id_end = ?', (vid, vid))
    meta = json.loads(con.execute('SELECT metadata FROM module_info WHERE info_id = 1').fetchone()[0] or '{}')
    meta['dropped_verses'] = {'verse_ids': sorted(rows), 'removed_text': {str(k): v for k, v in sorted(rows.items())}, 'why': a.why}
    con.execute('UPDATE module_info SET metadata = ? WHERE info_id = 1', (json.dumps(meta, ensure_ascii=False),))
    con.commit()
    con.execute('VACUUM')
    con.close()
    import swordcheck
    digest = swordcheck.compute_content_sha256(a.module, 'bible')
    con = sqlite3.connect(a.module)
    con.execute('UPDATE module_info SET content_sha256 = ? WHERE info_id = 1', (digest,))
    con.commit()
    con.close()
    print('dropped %d verse row(s): %s' % (len(rows), ', '.join(map(str, sorted(rows)))))


if __name__ == '__main__':
    main()
