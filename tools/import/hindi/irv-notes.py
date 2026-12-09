#!/usr/bin/env python3
"""Build the Hindi IRV study-notes module (a commentary) from the book introductions and footnotes that
eBible's USFM edition of the Indian Revised Version (hin2017, CC BY-SA 4.0) carries and the SWORD
conversion of the text drops.

  irv-notes.py hin2017_usfm.zip OUT.db --uuid UUID [--bible bible_irv_hi.db] [--report FILE]

One 'book' entry per book (\\is/\\ip/\\iot/\\io introduction, scope link over the whole book) and one
'verse' entry per verse that carries footnotes (\\f ... \\f*, shown as "quote: note"). Verse numbers are
the USFM's; with --bible each is checked against that module's verses and unknown ones are listed in the
report (the IRV's numbering equals the KJV's except in a handful of verses).
Python 3 stdlib only, plus the Door43 importer's schema helpers (BIBLE_REPO must point at a Bible checkout).
"""
import argparse, hashlib, html, json, os, re, sqlite3, sys, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'door43'))
from door43lib import schema  # noqa: E402

CODES = ("GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN "
         "HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH "
         "1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV").split()
NUM = {c: i + 1 for i, c in enumerate(CODES)}
SOURCE_URL = 'https://ebible.org/Scriptures/hin2017_usfm.zip'
LICENSE_URL = 'https://creativecommons.org/licenses/by-sa/4.0/'
MARK = re.compile(r'\\\+?[a-z]+\d?\*?')


def clean(s):
    return re.sub(r'\s+', ' ', MARK.sub('', s)).strip()


def esc(s):
    return html.escape(s, quote=False)


def footnotes(body):
    """[(quote, note)] for each \\f ... \\f* in a verse's text."""
    out = []
    for m in re.finditer(r'\\f \+(.*?)\\f\*', body, flags=re.S):
        raw = re.sub(r'\\fr\s+\S+', '', m.group(1))
        q = re.search(r'\\fq\s+(.*?)(?=\\ft|\\fq\s|$)', raw, flags=re.S)
        t = re.search(r'\\ft\s+(.*)', raw, flags=re.S)
        quote, note = clean(q.group(1)) if q else '', clean(t.group(1)) if t else ''
        if not note and not quote:
            continue
        out.append((quote, note))
    return out


def parse_book(text):
    """(intro_html, {(chapter, verse): [(quote, note)]}, intro_found)"""
    lines = text.split('\n')
    intro, ch, verse_text, cur = [], 0, {}, None
    for line in lines:
        m = re.match(r'\\c (\d+)', line)
        if m:
            ch, cur = int(m.group(1)), None
            continue
        m = re.match(r'\\v (\d+)(?:-(\d+))?\s?(.*)', line)
        if m:
            cur = (ch, int(m.group(1)))
            verse_text.setdefault(cur, [])
            verse_text[cur].append(m.group(3))
            continue
        if ch == 0:
            intro.append(line)
        elif cur and not re.match(r'\\(s\d?|r|d|ms\d?|mr|sp|c|cl|cp)\b', line):
            verse_text[cur].append(line)
    notes = {k: footnotes('\n'.join(v)) for k, v in verse_text.items()}
    return intro_html(intro), {k: v for k, v in notes.items() if v}


def intro_html(lines):
    html_parts, items = [], []
    def flush():
        if items:
            html_parts.append('<ul>' + ''.join('<li>%s</li>' % esc(i) for i in items) + '</ul>')
            items.clear()
    for line in lines:
        m = re.match(r'\\(is\d?|iot|ip|io\d|ipi|im|imt\d?)\s*(.*)', line)
        if not m:
            continue
        tag, body = m.group(1), clean(m.group(2))
        if not body:
            continue
        if re.match(r'io\d$', tag):
            items.append(body)
            continue
        flush()
        if tag.startswith('is') or tag == 'iot':
            html_parts.append('<h4>%s</h4>' % esc(body))
        else:
            html_parts.append('<p>%s</p>' % esc(body))
    flush()
    return '\n'.join(html_parts)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('zip'); ap.add_argument('out'); ap.add_argument('--uuid', required=True)
    ap.add_argument('--bible'); ap.add_argument('--report')
    a = ap.parse_args()
    zsha = hashlib.sha256(open(a.zip, 'rb').read()).hexdigest()
    known = None
    if a.bible:
        c = sqlite3.connect(a.bible)
        known = {r[0] for r in c.execute('SELECT verse_id FROM bible_verse')}
        c.close()
    books = {}
    with zipfile.ZipFile(a.zip) as z:
        for n in z.namelist():
            if n.endswith('.usfm'):
                t = z.read(n).decode('utf-8')
                code = re.search(r'\\id (\w+)', t)[1]
                if code in NUM:
                    books[NUM[code]] = t
    if len(books) != 66:
        sys.exit('expected 66 books, found %d' % len(books))
    verse_ids = sorted(known) if known else None
    conn = schema.create_db(a.out, 'commentary', overwrite=True)
    n_intro = n_notes = n_verse_entries = 0
    unknown = []
    meta = {
        'derivative': True, 'content_format': 'html',
        'attribution': 'Indian Revised Version (IRV) Hindi, book introductions and footnotes, © 2017, 2018, 2019 Bridge Connectivity Solutions Pvt. Ltd., CC BY-SA 4.0. Available at https://ebible.org/find/details.php?id=hin2017 .',
        'modifications': 'Extracted from the USFM edition of the IRV (introductions and footnotes only; the Bible text is the separate module IRV-HI): markers removed, notes grouped by verse and shown as HTML.',
        'notices': ['Made available under the Creative Commons Attribution-ShareAlike 4.0 licence. Changes made: extraction and format conversion only.'],
        'source': {'url': SOURCE_URL, 'zip_sha256': zsha},
    }
    with conn:
        schema.insert_module_info(
            conn, 'commentary', module_uuid=a.uuid, abbreviation='IRV-NOTES-HI',
            full_name='इंडियन रिवाइज्ड वर्जन (IRV) हिंदी: पुस्तक परिचय और टिप्पणियाँ (IRV Introductions and Notes)',
            author='Bridge Connectivity Solutions Pvt. Ltd.', publisher='Bridge Connectivity Solutions',
            year_published=2019, description='IRV Hindi book introductions and verse footnotes. CC BY-SA 4.0.',
            language_code='hi', right_to_left=0, content_version='hin2017-2023-04-11',
            copyright='Copyright © 2017, 2018, 2019 Bridge Connectivity Solutions Pvt. Ltd.',
            license_spdx='CC-BY-SA-4.0', license_url=LICENSE_URL, source_url=SOURCE_URL,
            versification='kjv-english', metadata=meta)
        for b in sorted(books):
            intro, notes = parse_book(books[b])
            if intro:
                cur = conn.execute('INSERT INTO commentary_entry (verse_id_start, verse_id_end, entry_level, content, word_count, metadata)'
                                   ' VALUES (NULL, NULL, ?, ?, ?, ?)',
                                   ('book', intro, len(re.sub(r'<[^>]+>', ' ', intro).split()), json.dumps({'book': CODES[b - 1], 'kind': 'introduction'})))
                if verse_ids:
                    lo = [v for v in verse_ids if v // 1000000 == b]
                    conn.execute('INSERT INTO verse_link (source_type, source_id, verse_id_start, verse_id_end, link_type, sort_order)'
                                 " VALUES ('commentary_entry', ?, ?, ?, 'scope', 0)", (cur.lastrowid, lo[0], lo[-1]))
                n_intro += 1
            for (ch, v), items in sorted(notes.items()):
                vid = b * 1000000 + ch * 1000 + v
                if known is not None and vid not in known:
                    unknown.append('%s %d:%d' % (CODES[b - 1], ch, v))
                    continue
                body = '\n'.join('<p>%s%s</p>' % ('<strong>%s</strong> ' % esc(q) if q else '', esc(n)) for q, n in items)
                conn.execute('INSERT INTO commentary_entry (verse_id_start, verse_id_end, entry_level, content, word_count, metadata)'
                             ' VALUES (?, ?, ?, ?, ?, ?)',
                             (vid, vid, 'verse', body, len(re.sub(r'<[^>]+>', ' ', body).split()),
                              json.dumps({'book': CODES[b - 1], 'chapter': ch, 'notes': len(items)})))
                n_verse_entries += 1
                n_notes += len(items)
        conn.commit()
        conn.execute('PRAGMA wal_checkpoint(TRUNCATE)')
        conn.execute('PRAGMA journal_mode=DELETE')
    conn.close()
    rep = {'book_introductions': n_intro, 'verse_entries': n_verse_entries, 'notes': n_notes, 'unknown_verses': unknown, 'zip_sha256': zsha}
    if a.report:
        json.dump(rep, open(a.report, 'w'), indent=1)
    print(json.dumps({k: v for k, v in rep.items() if k != 'unknown_verses'}), 'unknown:', unknown[:10])


if __name__ == '__main__':
    main()
