#!/usr/bin/env python3
"""Wikisource transcriptions -> book modules (task 0245).

    wikisource.py pin   <id> --sources FILE            # record the current revision of every page
    wikisource.py build <id> --sources FILE --work-dir W  # fetch those revisions, write W/out/<lang>/book_<ABBR>.db

A source (data/sources.json) names a Wikisource index page: its `== headings ==`
become parent sections and every `[[/Subpage|Label]]` link in it becomes a
chapter, in page order. `pin` stores each page's revision id in the sources
file, so a build always reads the same text; a page edited since is still read
at the pinned revision.

Wikitext to the module's HTML subset: paragraphs, == headings ==, lists,
'''bold''' / ''italic'', <poem>, internal links reduced to their label;
files, categories, interwiki links and the {{Отексте}} header are dropped.
<ref> notes become numbered notes at the end of the chapter. {{Библия|Рим|6:23}}
(ru) is written out as "Рим 6:23" for link-references.js to resolve. Any other
template is dropped and counted in the report, so nothing disappears unseen.

Needs BIBLE_REPO (the module schema) and network access to the wiki's API.
Python 3 stdlib only.
"""

import argparse
import hashlib
import html
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'door43'))
from door43lib import schema  # noqa: E402  (module schema from BIBLE_REPO)

USER_AGENT = 'bible-scripts-wikisource-importer/1.0 (Keep Thy Heart module build; https://github.com/KeepThyHeart)'
DROP_TEMPLATES = {'отексте', 'subpagename', 'pagename', 'clear', 'clearfix'}


# ------------------------------------------------------------------ fetching

def api(site, params, tries=5):
    q = urllib.parse.urlencode({**params, 'format': 'json', 'formatversion': '2'})
    url = f'https://{site}/w/api.php?{q}'
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': USER_AGENT})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.loads(r.read().decode('utf-8'))
        except Exception as e:  # noqa: BLE001  (rate limits and transient errors: back off)
            if i == tries - 1:
                raise RuntimeError(f'{site} API failed: {e}') from e
            time.sleep(3 * (i + 1))


def latest(site, titles):
    """{title: (revid, text)} for the current revisions."""
    out = {}
    for i in range(0, len(titles), 10):
        d = api(site, {'action': 'query', 'prop': 'revisions', 'rvprop': 'ids|content', 'rvslots': 'main',
                       'titles': '|'.join(titles[i:i + 10])})
        for p in d['query']['pages']:
            if 'missing' in p:
                raise RuntimeError(f'page missing: {p["title"]}')
            rev = p['revisions'][0]
            out[p['title']] = (rev['revid'], rev['slots']['main']['content'])
        time.sleep(1)
    return out


def by_revid(site, revids, cache):
    """{revid: (title, text)}, cached as JSON per revision in `cache`."""
    os.makedirs(cache, exist_ok=True)
    out, need = {}, []
    for r in revids:
        f = os.path.join(cache, f'{r}.json')
        if os.path.exists(f):
            with open(f, encoding='utf-8') as fh:
                j = json.load(fh)
            out[r] = (j['title'], j['text'])
        else:
            need.append(r)
    for i in range(0, len(need), 10):
        d = api(site, {'action': 'query', 'prop': 'revisions', 'rvprop': 'ids|content', 'rvslots': 'main',
                       'revids': '|'.join(map(str, need[i:i + 10]))})
        for p in d['query']['pages']:
            for rev in p['revisions']:
                out[rev['revid']] = (p['title'], rev['slots']['main']['content'])
                with open(os.path.join(cache, f'{rev["revid"]}.json'), 'w', encoding='utf-8') as fh:
                    json.dump({'title': p['title'], 'revid': rev['revid'], 'text': rev['slots']['main']['content']},
                              fh, ensure_ascii=False)
        time.sleep(1)
    missing = [r for r in revids if r not in out]
    if missing:
        raise RuntimeError(f'revisions not returned: {missing}')
    return out


# ------------------------------------------------------------- index parsing

LINK_RE = re.compile(r'\[\[\s*/([^|\]]+?)\s*(?:\|([^\]]*))?\]\]')


def parse_index(text):
    """[(level, title)] headings and [(title_label, subpage)] chapters, in order, as one list of items."""
    items = []
    for line in strip_templates(text, {}, keep_bible=False).split('\n'):
        h = re.match(r'^(=+)\s*(.*?)\s*\1\s*$', line)
        if h:
            items.append(('heading', inline_text(h.group(2))))
            continue
        m = LINK_RE.search(line)
        if m and re.match(r'^[*#:]', line.strip()):
            prefix = re.sub(r'^[*#:]+\s*', '', line[:m.start()].strip())
            if re.fullmatch(r'[IVXLC]+', prefix):
                prefix += '.'  # "II Тесные врата" -> "II. Тесные врата", as in part I
            label = (m.group(2) or m.group(1)).strip()
            title = f'{prefix} {label}'.strip() if prefix else label
            items.append(('chapter', inline_text(title), m.group(1).strip()))
    return items


# ----------------------------------------------------------- wikitext -> HTML

def strip_templates(text, counts, keep_bible=True):
    """Remove {{...}} (nested), writing out {{Библия|book|ref}} as text."""
    out, i, n = [], 0, len(text)
    while i < n:
        if text.startswith('{{', i):
            depth, j = 0, i
            while j < n:
                if text.startswith('{{', j):
                    depth += 1
                    j += 2
                elif text.startswith('}}', j):
                    depth -= 1
                    j += 2
                    if depth == 0:
                        break
                else:
                    j += 1
            body = text[i + 2:j - 2]
            parts = [p.strip() for p in body.split('|')]
            name = parts[0].lower()
            if keep_bible and name in ('библия', 'bible') and len(parts) >= 3:
                out.append(f'{parts[1]} {":".join(parts[2:])}')
                counts['bible_template'] = counts.get('bible_template', 0) + 1
            elif name not in DROP_TEMPLATES:
                counts[f'template {parts[0]}'] = counts.get(f'template {parts[0]}', 0) + 1
            i = j
        else:
            out.append(text[i])
            i += 1
    return ''.join(out)


def esc(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def inline_text(s):
    """Plain text of a wikitext fragment (no markup)."""
    s = re.sub(r'\[\[[^\]|]*\|([^\]]*)\]\]', r'\1', s)
    s = re.sub(r'\[\[([^\]]*)\]\]', r'\1', s)
    s = re.sub(r"'{2,}", '', s)
    s = re.sub(r'<[^>]+>', '', s)
    return html.unescape(s).strip()


def inline_html(s):
    """One paragraph of wikitext -> escaped HTML with <strong>/<em>."""
    s = html.unescape(s)
    s = re.sub(r'\[\[(?:Файл|File|Изображение|Image|Категория|Category)\s*:[^\]]*(?:\[\[[^\]]*\]\][^\]]*)*\]\]', '', s, flags=re.I)
    s = re.sub(r'\[\[[a-z]{2,3}(?:-[a-z]+)?:[^\]]*\]\]', '', s)                     # interwiki
    s = re.sub(r'\[\[[^\]|]*\|([^\]]*)\]\]', r'\1', s)
    s = re.sub(r'\[\[([^\]]*)\]\]', r'\1', s)
    s = re.sub(r'\[(?:https?:)?//\S+\s+([^\]]*)\]', r'\1', s)                      # external link label
    s = re.sub(r'<br\s*/?>', ' ', s, flags=re.I)
    s = re.sub(r'</?(?:span|div|center|small|big|font|u|s|sup|sub|nowiki|section)\b[^>]*>', '', s, flags=re.I)
    s = esc(s)
    s = re.sub(r"'''(.+?)'''", r'<strong>\1</strong>', s)
    s = re.sub(r"''(.+?)''", r'<em>\1</em>', s)
    s = s.replace("'''", '').replace("''", '')
    s = re.sub(r'[ \t]+', ' ', s).strip()
    return s.replace(' ', '<br>')


def to_html(text, counts):
    """A chapter's wikitext -> (html, words)."""
    notes = []

    def ref(m):
        body = m.group(1) or ''
        notes.append(inline_html(body))
        return f' [{len(notes)}]'
    text = text.replace('\r\n', '\n')
    text = re.sub(r'<!--.*?-->', '', text, flags=re.S)
    text = re.sub(r'<ref\b[^>/]*/>', '', text, flags=re.I)
    text = re.sub(r'<ref\b[^>]*>(.*?)</ref>', ref, text, flags=re.I | re.S)
    text = re.sub(r'<references\s*/?>', '', text, flags=re.I)
    text = strip_templates(text, counts)
    text = re.sub(r'__[A-ZА-Я]+__', '', text)
    # <poem>: keep its line breaks
    text = re.sub(r'<poem[^>]*>(.*?)</poem>', lambda m: '\n\n' + '<br>'.join(l for l in m.group(1).strip().split('\n')) + '\n\n',
                  text, flags=re.I | re.S)
    blocks, para, lst = [], [], None

    def flush_para():
        if para:
            h = inline_html(' '.join(para))
            if h:
                blocks.append(f'<p>{h}</p>')
            para.clear()

    def flush_list():
        nonlocal lst
        if lst:
            tag, items = lst
            blocks.append(f'<{tag}>' + ''.join(f'<li>{i}</li>' for i in items) + f'</{tag}>')
            lst = None
    for line in text.split('\n'):
        s = line.rstrip()
        if not s.strip():
            flush_para()
            flush_list()
            continue
        h = re.match(r'^(=+)\s*(.*?)\s*\1\s*$', s)
        if h:
            flush_para()
            flush_list()
            lvl = min(6, max(3, len(h.group(1)) + 1))
            t = inline_html(h.group(2))
            if t:
                blocks.append(f'<h{lvl}>{t}</h{lvl}>')
            continue
        lm = re.match(r'^([*#])+\s*(.*)$', s)
        if lm:
            flush_para()
            tag = 'ul' if lm.group(1) == '*' else 'ol'
            if not lst or lst[0] != tag:
                flush_list()
                lst = (tag, [])
            item = inline_html(lm.group(2))
            if item:
                lst[1].append(item)
            continue
        if re.match(r'^-{4,}\s*$', s):
            flush_para()
            flush_list()
            continue
        flush_list()
        para.append(s.lstrip(':').strip())
    flush_para()
    flush_list()
    if notes:
        blocks.append('<h4>Примечания</h4>' if counts.get('_lang') == 'ru' else '<h4>Notes</h4>')
        blocks.append('<ol>' + ''.join(f'<li>{n}</li>' for n in notes) + '</ol>')
        counts['ref notes'] = counts.get('ref notes', 0) + len(notes)
    out = unicodedata.normalize('NFC', '\n'.join(blocks))
    words = len(re.sub(r'<[^>]+>', ' ', out).split())
    return out, words


# ------------------------------------------------------------------ commands

def load_sources(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def find(sources, sid):
    for s in sources['sources']:
        if s['id'] == sid:
            return s
    raise SystemExit(f'unknown source {sid}')


def cmd_pin(a):
    data = load_sources(a.sources)
    src = find(data, a.id)
    idx = latest(src['site'], [src['index']])
    revid, text = idx[src['index']]
    subs = [f"{src['index']}/{it[2]}" for it in parse_index(text) if it[0] == 'chapter']
    pages = latest(src['site'], subs)
    src['revisions'] = {src['index']: revid, **{t: pages[t][0] for t in subs}}
    src['pinned'] = time.strftime('%Y-%m-%d')
    with open(a.sources, 'w', encoding='utf-8') as f:
        f.write(json.dumps(data, ensure_ascii=False, indent=1) + '\n')
    print(f'{a.id}: pinned {len(src["revisions"])} revisions')


def cmd_build(a):
    data = load_sources(a.sources)
    src = find(data, a.id)
    revs = src.get('revisions')
    if not revs:
        raise SystemExit(f'{a.id}: not pinned; run pin first')
    cache = os.path.join(a.work_dir, 'cache', src['site'])
    texts = by_revid(src['site'], list(revs.values()), cache)
    by_title = {t: texts[r][1] for t, r in revs.items()}
    items = parse_index(by_title[src['index']])
    counts = {'_lang': src['lang']}
    out_dir = os.path.join(a.work_dir, 'out', src['lang'])
    db_path = os.path.join(out_dir, f"book_{src['abbreviation']}.db")
    conn = schema.create_db(db_path, 'book', overwrite=True)
    digest = hashlib.sha256(json.dumps(sorted(revs.items()), ensure_ascii=False).encode()).hexdigest()
    meta = {
        'derivative': True,
        'content_format': 'html',
        'attribution': src['attribution'],
        'modifications': ('Converted from the Wikisource transcription (wikitext at the pinned revisions) to the Bible '
                          'app module format: wikitext to HTML, page navigation, images and categories removed, '
                          'footnotes numbered at the end of each chapter, Bible references linked.'),
        'notices': src.get('notices', []),
        'wikisource': {'site': src['site'], 'index': src['index'], 'revisions': revs, 'revisions_sha256': digest},
        **src.get('metadata', {}),
    }
    cols = {k: src[k] for k in ('module_uuid', 'abbreviation', 'full_name', 'author', 'publisher', 'year_published',
                                'description', 'copyright', 'license_spdx', 'license_url') if src.get(k) is not None}
    schema.insert_module_info(conn, 'book', language_code=src['lang'], right_to_left=0,
                              content_version=src.get('pinned'), versification='kjv-english',
                              source_url=f"https://{src['site']}/wiki/{urllib.parse.quote(src['index'].replace(' ', '_'))}",
                              metadata=meta, **cols)
    parent, order, n_ch, words_total = None, 0, 0, 0
    for it in items:
        order += 1
        if it[0] == 'heading':
            cur = conn.execute('INSERT INTO book_section (parent_section_id, section_number, sort_order, title, content,'
                               ' word_count, metadata) VALUES (NULL, NULL, ?, ?, NULL, 0, NULL)', (order, it[1]))
            parent = cur.lastrowid
            continue
        title = f"{src['index']}/{it[2]}"
        body, words = to_html(by_title[title], counts)
        n_ch += 1
        words_total += words
        conn.execute('INSERT INTO book_section (parent_section_id, section_number, sort_order, title, content,'
                     ' word_count, metadata) VALUES (?, ?, ?, ?, ?, ?, ?)',
                     (parent, str(n_ch), order, it[1], body, words,
                      json.dumps({'wikisource_page': title, 'revid': revs[title]}, ensure_ascii=False)))
    conn.commit()
    conn.close()
    counts.pop('_lang')
    rep = {'module': db_path, 'abbreviation': src['abbreviation'], 'chapters': n_ch, 'words': words_total,
           'markup': counts, 'revisions_sha256': digest}
    os.makedirs(os.path.join(a.work_dir, 'reports'), exist_ok=True)
    with open(os.path.join(a.work_dir, 'reports', f"{src['abbreviation']}.json"), 'w', encoding='utf-8') as f:
        json.dump(rep, f, ensure_ascii=False, indent=1)
    print(json.dumps(rep, ensure_ascii=False))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    for name in ('pin', 'build'):
        p = sub.add_parser(name)
        p.add_argument('id')
        p.add_argument('--sources', default=os.path.join(HERE, 'data', 'sources.json'))
        if name == 'build':
            p.add_argument('--work-dir', required=True)
    a = ap.parse_args(argv)
    {'pin': cmd_pin, 'build': cmd_build}[a.cmd](a)


if __name__ == '__main__':
    main()
