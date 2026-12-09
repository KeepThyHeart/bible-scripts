#!/usr/bin/env python3
"""Build the Hindi (hi) book-name table in the Bible app's reference-engine locale format
(packages/core/src/Reference/locales/<tag>.json) from the eBible IRV and Biblica Open USFM
headings (\\h, \\toc1, \\toc3), plus a few hand-added spellings.

  gen-book-names.py IRV_USFM_DIR CV_USFM_DIR OUT.json

IRV_USFM_DIR holds the unzipped https://ebible.org/Scriptures/hin2017_usfm.zip and CV_USFM_DIR
hincv_usfm.zip. Names follow the traditional Hindi Bible (Hindi O.V.) wording that the IRV keeps.
Python 3 stdlib only. Output is deterministic.
"""
import glob, json, re, sys

# KJV order, book number 1..66
ORDER = ("GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN "
         "HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI "
         "TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV").split()

# Extra spellings seen in print or typed by readers (same book only; checked for clashes below).
EXTRA = {
    'LEV': ['लैव्यवस्था', 'लैव्य व्यवस्था'],
    'DEU': ['व्यवस्था विवरण', 'व्यवस्था-विवरण', 'व्य'],
    'NEH': ['नहेमायाह'],
    'JDG': ['न्या.'],
    'PSA': ['भजन', 'भजनसंहिता', 'भजन-संहिता', 'स्तोत्र'],
    'SNG': ['श्रेष्ठ गीत', 'सर्वश्रेष्ठ गीत'],
    'EZK': ['यहेजकेल'],
    'MAT': ['मत्ती रचित सुसमाचार', 'मत्ती का सुसमाचार', 'मत्ती की इंजील'],
    'MRK': ['मरकुस रचित सुसमाचार', 'मरकुस का सुसमाचार'],
    'LUK': ['लूका रचित सुसमाचार', 'लूका का सुसमाचार'],
    'JHN': ['यूहन्ना रचित सुसमाचार', 'यूहन्ना का सुसमाचार', 'यूहन्ना'],
    'ACT': ['प्रेरितों के कार्य', 'प्रेरितों', 'प्रे.का.', 'प्रेरित'],
    'ROM': ['रोमियों के नाम पत्री', 'रोमियो', 'रोमि.'],
    'REV': ['प्रकाशित वाक्य', 'यूहन्ना का प्रकाशितवाक्य'],
}

def head(text, key):
    m = re.search(r'\\' + key + r'\s+(.*)', text)
    return m.group(1).strip() if m else ''

def load(d):
    out = {}
    for f in glob.glob(d + '/*.usfm'):
        t = open(f, encoding='utf8').read()
        out[re.search(r'\\id (\w+)', t).group(1)] = t
    return out

def main(irv_dir, cv_dir, out):
    irv, cv = load(irv_dir), load(cv_dir)
    books = {}
    seen = {}
    for n, code in enumerate(ORDER, 1):
        t, c = irv[code], cv[code]
        long_ = head(t, 'h')
        abbr = head(t, 'toc3')
        short = abbr.rstrip('.').strip()
        names = [head(t, 'toc1'), head(t, 'toc2'), head(c, 'h'), head(c, 'toc1'), head(c, 'toc3'), abbr] + EXTRA.get(code, [])
        # numbered books: also "1 X" without the space and with a Devanagari-free ordinal word form
        extra = []
        for nm in names + [long_, short]:
            m = re.match(r'^([123])\s*(\S.*)$', nm)
            if m:
                extra.append(m.group(1) + m.group(2))
        extra += [long_ + ' अध्याय']  # "उत्पत्ति अध्याय 24:1" (Open Bible Stories write references this way)
        aliases = []
        for nm in names + extra:
            nm = nm.strip()
            if nm and nm not in (long_, abbr, short) and nm not in aliases:
                aliases.append(nm)
        books[str(n)] = {'long': long_, 'medium': abbr, 'short': short, 'aliases': aliases}
        for nm in [long_, abbr, short] + aliases:
            seen.setdefault(re.sub(r'[\s.\-]', '', nm), set()).add(n)
    clashes = {k: sorted(v) for k, v in seen.items() if len(v) > 1}
    if clashes:
        sys.exit('name clashes: ' + json.dumps(clashes, ensure_ascii=False))
    data = {
        'tag': 'hi',
        'name': 'Hindi',
        'status': 'draft',
        'direction': 'ltr',
        'source': ('Book headings (\\h, \\toc1, \\toc3) of the Indian Revised Version, Hindi (eBible hin2017, CC BY-SA 4.0, '
                   '(c) Bridge Connectivity Solutions Pvt. Ltd.), which keeps the traditional Hindi O.V. names; '
                   'alternates from the Open Hindi Contemporary Version (eBible hincv, Biblica) and a few hand-added spellings. '
                   'Drafted by Claude, needs native review (task 0261).'),
        'match': {'foldMarks': False, 'minPrefix': 3},
        'books': books,
        'ordinals': {
            '1': ['पहला', 'पहली', 'पहले'],
            '2': ['दूसरा', 'दूसरी', 'दूसरे'],
            '3': ['तीसरा', 'तीसरी', 'तीसरे'],
        },
        'syntax': {'chapterVerse': [':'], 'range': ['-'], 'list': [',', ';'],
                   'chapterSuffix': ['अध्याय'], 'verseSuffix': ['पद', 'वचन']},
        'format': {'bookGap': ' ', 'chapterVerse': ':', 'range': '-', 'list': '; ', 'verseList': ', '},
    }
    with open(out, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print('wrote', out, len(books), 'books')

if __name__ == '__main__':
    main(*sys.argv[1:4])
