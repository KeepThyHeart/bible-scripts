#!/usr/bin/env python3
"""Fill the Hebrew surface word of every Strong's-tagged Old Testament row of the KJV module.

The SWORD KJV tags English words with Strong's numbers and carries a Greek surface word for
the New Testament rows only: `interlinear_word.original_word` is NULL for every H-numbered
row, so Study Mode had a number and an English gloss but no Hebrew. This script aligns each
KJV verse's H-numbered rows to the words of the same verse in the Open Scriptures Hebrew
Bible (OSHB, the Westminster Leningrad Codex with lemma data) and writes the pointed Hebrew
word into `original_word`, the field the New Testament Greek uses.

    add-oshb-hebrew.py --db bible_kjv.db --morphhb DIR [--content-version 3.1.1] [--report FILE]

DIR is a checkout of https://github.com/openscriptures/morphhb (the `wlc/*.xml` files and
`wlc/VerseMap.xml` are read). The 0253 build is pinned to commit
db6c5c9b46b8f39346f10915ddb1a70dcd429901. The XML is treated as data and parsed with the
standard library only.

How rows are matched
--------------------
1. Strong's number. A WLC `<w lemma="c/d/776">` is reduced to the plain number(s): letters
   before `/` are prefixes (`c` and, `d` the, `b` in, `l` to, `m` from, `k` as, `s` that,
   `i` interrogative), a trailing ` a`/` b` or `+` is an augmentation of the number. KJV
   `H07225` and WLC `7225` are both read as the integer 7225.
2. Verse. `VerseMap.xml` and the `<note>KJV:Ps.3.1</note>` markers inside the WLC verses say
   which KJV verse each stretch of WLC words belongs to (Gen 31:55/32:1, Mal 3:19-24 = 4:1-6,
   Joel 2:28-32 = 3:1-5, the 8 split verses, ...). The notes win over the map because they
   also split a WLC verse in the middle. A Psalm title that is a WLC verse of its own has no
   KJV verse (the KJV module keeps it as a heading with no interlinear rows) and is left out;
   a title inside verse 1 (Ps 23:1) stays in the pool, where its words simply find no row.
3. Pairing inside a verse. Rows and WLC words are both in reading order, but English and
   Hebrew order differ. A monotone alignment (dynamic programming) first pairs the most rows
   to words of the same number, preferring pairs at the same relative position; rows still
   unpaired then take the first unused word of the same number. A row with no word left, or
   a number the verse does not contain, stays NULL and the app's lexicon fallback applies.
   Three KJV numbers that OSHB files under a variant (EQUIVALENT_NUMBERS: H582 men -> H376,
   two spellings of Hezekiah and of Hadadezer) get a last pass over the words still unused.
4. Ketiv/qere: the qere (the reading, pointed) is what is written, and the slot answers to
   the numbers of both readings.

What is written
---------------
The whole WLC word as written in the text: attached prefixes and suffixes are kept (so the
row for "unto the Levites" shows one pointed word, the way SwordSearcher shows it), the `/`
morpheme separators are dropped, cantillation accents (U+0591-U+05AF) are stripped, vowel
points, dagesh, sin/shin dots and meteg are kept. The maqqef between words is a separate
element in the source and is not part of any word. A KJV word that carries two numbers
(H0853 + H01254 on "created") gets one row per number; each row gets the Hebrew word of its
own number (the object marker and the verb are different Hebrew words).

Provenance: the module records the source, its commit and licences in module_info.metadata
(`hebrew_source`, `component_licenses`, `attribution`) and the credit in `copyright`.
OSHB lemma and morphology data are CC BY 4.0 ("credit the Open Scriptures Hebrew Bible
Project"); the WLC text is public domain. `content_sha256` hashes the verse text only, so it
does not change; set a new `--content-version` so catalogs notice the new file.
Idempotent: the OT rows are reset and refilled on every run.
"""
import argparse
import collections
import json
import re
import sqlite3
import sys
import xml.etree.ElementTree as ET

OSIS = '{http://www.bibletechnologies.net/2003/OSIS/namespace}'
APT = '{http://www.APTBibleTools.com/namespace}'

# KJV book number (1..39) -> OSIS book name used by the morphhb files
BOOKS = ['Gen', 'Exod', 'Lev', 'Num', 'Deut', 'Josh', 'Judg', 'Ruth', '1Sam', '2Sam', '1Kgs', '2Kgs', '1Chr',
         '2Chr', 'Ezra', 'Neh', 'Esth', 'Job', 'Ps', 'Prov', 'Eccl', 'Song', 'Isa', 'Jer', 'Lam', 'Ezek', 'Dan',
         'Hos', 'Joel', 'Amos', 'Obad', 'Jonah', 'Mic', 'Nah', 'Hab', 'Zeph', 'Hag', 'Zech', 'Mal']

# KJV Strong's numbers whose words OSHB numbers differently, found by checking every unmatched row
# against the unused words of its verse (a pair is listed only when the same variant explained all
# or nearly all of that number's unmatched rows, and the lexicon says it is the same word):
#   H582 (enosh, "men") is the plural of H376 (ish; Strong's: 376 is "contracted for 582");
#   H3169 and H2396 are the two spellings of Hezekiah; H1928 and H1909 of Hadadezer.
# Other near misses (H4714 Egypt vs H4713 Egyptian, H7125 vs H7122, ...) are different words and
# stay unmatched, so the app's lexicon fallback applies.
EQUIVALENT_NUMBERS = {582: (376,), 3169: (2396,), 1928: (1909,)}

MORPHHB_COMMIT = 'db6c5c9b46b8f39346f10915ddb1a70dcd429901'
MORPHHB_URL = 'https://github.com/openscriptures/morphhb'
NOTICE = ('Hebrew words of the Old Testament interlinear: original work of the Open Scriptures Hebrew '
          'Bible available at ' + MORPHHB_URL + ' (Open Scriptures Hebrew Bible Project), based on the '
          'Westminster Leningrad Codex. WLC text: public domain. Lemma data used to align the words: '
          'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Changes: cantillation accents and '
          'morpheme separators removed; words aligned to the KJV Strong\'s numbers.')

_ACCENTS = re.compile('[֑-֯]')
_NUMBER = re.compile(r'^(\d+)')


def lemma_numbers(lemma):
    """Plain Strong's numbers of an OSHB lemma: 'c/d/776' -> [776], '1254 a' -> [1254], '1008+' -> [1008]."""
    out = []
    for part in (lemma or '').split('/'):
        m = _NUMBER.match(part.strip())
        if m:
            out.append(int(m.group(1)))
    return out


def surface(text):
    """The Hebrew word as written into original_word (see the module docstring)."""
    return _ACCENTS.sub('', text.replace('/', '')).strip()


def strip_part(ref):
    """'Ps.13.6!a' -> 'Ps.13.6'"""
    return ref.split('!')[0]


def kjv_ref(verse_id):
    return '%s.%d.%d' % (BOOKS[verse_id // 1000000 - 1], verse_id // 1000 % 1000, verse_id % 1000)


class Slot:
    """One Hebrew word position of a verse: its text and the Strong's numbers it answers to."""
    __slots__ = ('text', 'numbers', 'plus')

    def __init__(self, text, numbers, plus=False):
        self.text = text
        self.numbers = frozenset(numbers)
        self.plus = plus  # lemma ends in '+': a compound name or number continuing in the next word


def _word(w):
    lemma = w.get('lemma') or ''
    return Slot(surface(''.join(w.itertext())), lemma_numbers(lemma), lemma.rstrip().endswith('+'))


def _merge_compounds(tokens):
    """Join `1008+` words with the word(s) after them: "Mahaneh-dan" is one KJV row, two WLC words.

    The first parts carry the lemma `4265+`, the last one plain `4265`. The words are joined
    with the maqqef when the source has one between them, else with a space.
    """
    out = []
    i = 0
    while i < len(tokens):
        kind, x, *rest = tokens[i]
        if kind == 'slot' and x.plus:
            text, numbers, j = x.text, set(x.numbers), i + 1
            while j < len(tokens):
                k2, y, *r2 = tokens[j]
                if k2 == 'maqqef':
                    text += '\u05be'
                    j += 1
                    continue
                if k2 != 'slot':
                    break
                if not text.endswith('\u05be'):
                    text += ' '
                text += y.text
                numbers |= y.numbers
                j += 1
                if not y.plus:
                    break
            out.append(('slot', Slot(text, numbers)))
            i = j
        elif kind == 'maqqef':
            i += 1
        else:
            out.append((kind, x))
            i += 1
    return out


def read_wlc_verse(verse):
    """Tokens of one WLC <verse>: ('note', 'Ps.3.1') for a KJV marker, ('slot', Slot) for a word."""
    tokens = []
    for child in verse:
        tag = child.tag.replace(OSIS, '')
        if tag == 'w':
            ketiv = child.get('type') == 'x-ketiv'
            tokens.append(['slot', _word(child), ketiv])
        elif tag == 'seg':
            if child.get('type') == 'x-maqqef':
                tokens.append(['maqqef', None])
        elif tag == 'note':
            if (child.text or '').startswith('KJV:'):
                tokens.append(['note', child.text[4:].strip()])
            for rdg in child.iter(OSIS + 'rdg'):
                if rdg.get('type') != 'x-qere':
                    continue
                for qw in rdg.iter(OSIS + 'w'):
                    q = _word(qw)
                    back = len(tokens) - 1
                    while back >= 0 and tokens[back][0] == 'maqqef':
                        back -= 1  # ketiv - maqqef - qere note
                    prev = tokens[back] if back >= 0 else None
                    if prev and prev[0] == 'slot' and len(prev) > 2 and prev[2]:
                        # qere of the preceding ketiv: show the read, pointed word, answer to both numbers
                        prev[1] = Slot(q.text, prev[1].numbers | q.numbers, q.plus)
                        prev[2] = False
                    else:
                        tokens.append(['slot', q, False])  # a word that is read but not written
    return _merge_compounds([(t[0], t[1]) for t in tokens])


def load_wlc(wlc_dir):
    """OSIS ref -> token list for every OT verse of the WLC."""
    verses = {}
    for book in BOOKS:
        root = ET.parse('%s/%s.xml' % (wlc_dir, book)).getroot()
        for v in root.iter(OSIS + 'verse'):
            verses[v.get('osisID')] = read_wlc_verse(v)
    return verses


def load_verse_map(wlc_dir):
    """WLC ref -> KJV ref for the `full` entries of VerseMap.xml (the same verse under another number).

    `partial` entries (a WLC verse that starts or ends in the middle of a KJV verse) are not
    used: the `KJV:` notes inside the WLC verses mark those split points exactly.
    """
    out = {}
    for v in ET.parse(wlc_dir + '/VerseMap.xml').getroot().iter(APT + 'verse'):
        if v.get('type') == 'full':
            out[v.get('wlc')] = v.get('kjv')
    return out


def build_pools(wlc, verse_map):
    """KJV ref -> list of Slot in reading order; also returns the Psalm-title words left out.

    A WLC verse's words go to the KJV verse of its leading `KJV:` note, else of the verse
    map, else of the same number. After a `KJV:` note inside the verse, to that note's verse.
    A verse with no note that shares its number with a note target is a Psalm title.
    """
    # Psalms: the verse (number) of each chapter where the KJV verse 1 begins; a note-less verse
    # before it is a title (Ps 3:1, and both title verses of Ps 51, 52, 54, 60)
    first_verse_at = {}
    for ref, toks in wlc.items():
        for k, x in toks:
            if k == 'note' and re.fullmatch(r'Ps\.\d+\.1', strip_part(x)):
                first_verse_at.setdefault(strip_part(x), int(ref.split('.')[2]))
    pools = collections.defaultdict(list)
    titles = []
    for ref, toks in wlc.items():
        has_note = any(k == 'note' for k, _ in toks)
        target = verse_map.get(ref, ref)
        if ref.startswith('Ps.') and not has_note:
            _, c, v = ref.split('.')
            if int(v) < first_verse_at.get('Ps.%s.1' % c, 0):
                titles.append(ref)
                continue
        for kind, x in toks:
            if kind == 'note':
                target = strip_part(x)
            else:
                pools[target].append(x)
    return pools, titles


def align(row_numbers, slots):
    """Pair rows (Strong's ints, reading order) with slots; returns a list, per row, of slot index or None."""
    n, m = len(row_numbers), len(slots)
    result = [None] * n
    if not n or not m:
        return result
    BIG = 10 ** 9
    # best[i][j]: best score aligning the first i rows with the first j slots
    best = [[0] * (m + 1) for _ in range(n + 1)]
    step = [[0] * (m + 1) for _ in range(n + 1)]  # 1 = match, 2 = skip row, 3 = skip slot
    for i in range(1, n + 1):
        num = row_numbers[i - 1]
        bi, bprev, sprev = best[i], best[i - 1], step[i]
        for j in range(1, m + 1):
            b, s = bprev[j], 2
            if bi[j - 1] > b:
                b, s = bi[j - 1], 3
            if num in slots[j - 1].numbers:
                # a match is worth more than any displacement; closer relative positions win ties
                # ... and between equal positions the earlier row wins (it is the primary row of
                # a doubled range, the one the reader shows)
                gain = BIG - abs((2 * i - 1) * m - (2 * j - 1) * n) * 4 - i
                if bprev[j - 1] + gain > b:
                    b, s = bprev[j - 1] + gain, 1
            bi[j], sprev[j] = b, s
    i, j = n, m
    while i > 0 and j > 0:
        s = step[i][j]
        if s == 1:
            result[i - 1] = j - 1
            i, j = i - 1, j - 1
        elif s == 2:
            i -= 1
        else:
            j -= 1
    # rows the monotone pass could not place take the first unused word of the same number
    used = {k for k in result if k is not None}
    for i, num in enumerate(row_numbers):
        if result[i] is None:
            for j, slot in enumerate(slots):
                if j not in used and num in slot.numbers:
                    result[i] = j
                    used.add(j)
                    break
    # last resort: a number OSHB files under its variant (EQUIVALENT_NUMBERS)
    for i, num in enumerate(row_numbers):
        if result[i] is None and num in EQUIVALENT_NUMBERS:
            for j, slot in enumerate(slots):
                if j not in used and slot.numbers.intersection(EQUIVALENT_NUMBERS[num]):
                    result[i] = j
                    used.add(j)
                    break
    return result


def classify_unmatched(num, slots, pool_exists):
    """Cause of a row left without a Hebrew word."""
    if not pool_exists:
        return 'no_wlc_verse'
    if any(num in s.numbers for s in slots):
        return 'more_kjv_rows_than_wlc_words'
    return 'number_not_in_wlc_verse'


def fill(db, wlc_dir):
    wlc = load_wlc(wlc_dir)
    pools, titles = build_pools(wlc, load_verse_map(wlc_dir))
    cur = db.cursor()
    cur.execute("UPDATE interlinear_word SET original_word = NULL WHERE verse_id < 40000000 "
                "AND strongs_number LIKE 'H%'")
    rows = cur.execute("SELECT interlinear_id, verse_id, strongs_number, word_position_start, word_position_end FROM interlinear_word "
                       "WHERE verse_id < 40000000 AND strongs_number LIKE 'H%' "
                       "ORDER BY verse_id, word_position_start, interlinear_id").fetchall()
    by_verse = collections.OrderedDict()
    for rid, vid, strongs, ws, we in rows:
        by_verse.setdefault(vid, []).append((rid, int(re.sub(r'\D', '', strongs) or 0), ws, we))
    stats = {'rows': len(rows), 'matched': 0, 'unmatched': collections.Counter(),
             'unmatched_numbers': collections.Counter(), 'verses': len(by_verse), 'psalm_titles_left_out': len(titles)}
    updates = []
    for vid, vrows in by_verse.items():
        ref = kjv_ref(vid)
        slots = pools.get(ref, [])
        pairing = align([r[1] for r in vrows], slots)
        # a slot that carries two numbers (compound name, ketiv/qere) also serves the second KJV
        # row on the same English words (Isa 7:14 "Immanuel" H6005 + H410)
        for i, (rid, num, ws, we) in enumerate(vrows):
            if pairing[i] is None:
                for j, (_, _, ws2, we2) in enumerate(vrows):
                    k2 = pairing[j]
                    if k2 is not None and (ws2, we2) == (ws, we) and num in slots[k2].numbers:
                        pairing[i] = k2
                        break
        for (rid, num, _, _), k in zip(vrows, pairing):
            if k is None:
                stats['unmatched'][classify_unmatched(num, slots, ref in pools)] += 1
                stats['unmatched_numbers'][num] += 1
            else:
                updates.append((slots[k].text, rid))
                stats['matched'] += 1
    cur.executemany("UPDATE interlinear_word SET original_word = ? WHERE interlinear_id = ?", updates)
    return stats


def record_provenance(db, content_version):
    row = db.execute('SELECT copyright, metadata FROM module_info WHERE info_id = 1').fetchone()
    copyright_, meta = row
    if NOTICE not in (copyright_ or ''):
        copyright_ = ((copyright_ + ' | ') if copyright_ else '') + NOTICE
    m = json.loads(meta) if meta else {}
    m['hebrew_source'] = {'name': 'Open Scriptures Hebrew Bible (OSHB, morphhb)', 'url': MORPHHB_URL,
                          'commit': MORPHHB_COMMIT, 'text_license': 'PD (Westminster Leningrad Codex)',
                          'lemma_license': 'CC-BY-4.0',
                          'credit': 'the Open Scriptures Hebrew Bible Project'}
    comp = m.get('component_licenses') or {}
    comp['hebrew_interlinear'] = 'WLC text PD; OSHB lemma data CC-BY-4.0'
    m['component_licenses'] = comp
    attribution = 'Hebrew words: original work of the Open Scriptures Hebrew Bible Project available at ' + MORPHHB_URL + ' (CC BY 4.0; cantillation removed, aligned to KJV Strong\'s numbers)'
    if attribution not in m.get('attribution', ''):
        m['attribution'] = ((m['attribution'] + ' ') if m.get('attribution') else '') + attribution
    db.execute('UPDATE module_info SET copyright = ?, metadata = ? WHERE info_id = 1',
               (copyright_, json.dumps(m, ensure_ascii=False, separators=(',', ':'))))
    # Both licences apply at once (text licence AND the OSHB CC BY 4.0 data).
    spdx = db.execute('SELECT license_spdx FROM module_info WHERE info_id = 1').fetchone()[0] or ''
    if 'CC-BY-4.0' not in spdx:
        db.execute('UPDATE module_info SET license_spdx = ? WHERE info_id = 1',
                   ((spdx + ' AND CC-BY-4.0') if spdx else 'CC-BY-4.0',))
    if content_version:
        db.execute('UPDATE module_info SET content_version = ? WHERE info_id = 1', (content_version,))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--db', required=True, help='converted KJV module (bible_kjv.db), modified in place')
    ap.add_argument('--morphhb', required=True, help='checkout of openscriptures/morphhb')
    ap.add_argument('--content-version', help='new module_info.content_version')
    ap.add_argument('--report', help='write the coverage report (JSON) here')
    a = ap.parse_args(argv)

    db = sqlite3.connect(a.db)
    with db:
        stats = fill(db, a.morphhb.rstrip('/') + '/wlc')
        if stats['rows'] and 100.0 * stats['matched'] / stats['rows'] < 95.0:
            db.rollback()
            sys.exit('coverage below 95%%: %d of %d rows; nothing written' % (stats['matched'], stats['rows']))
        record_provenance(db, a.content_version)
    db.close()
    pct = 100.0 * stats['matched'] / stats['rows'] if stats['rows'] else 0.0
    unmatched = dict(stats['unmatched'])
    print('OT rows with an H number: %d; Hebrew word written: %d (%.2f%%)' % (stats['rows'], stats['matched'], pct))
    print('unmatched by cause:', unmatched)
    print('most frequent unmatched numbers:', stats['unmatched_numbers'].most_common(10))
    if a.report:
        with open(a.report, 'w', encoding='utf-8') as f:
            json.dump({'rows': stats['rows'], 'matched': stats['matched'], 'percent': round(pct, 3),
                       'unmatched_by_cause': unmatched,
                       'unmatched_numbers': stats['unmatched_numbers'].most_common(),
                       'psalm_title_verses_left_out': stats['psalm_titles_left_out'],
                       'morphhb_commit': MORPHHB_COMMIT}, f, ensure_ascii=False, indent=1)
    return 0 if pct >= 95.0 else 1


if __name__ == '__main__':
    sys.exit(main())
