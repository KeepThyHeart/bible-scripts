"""Open Bible Stories translation notes and questions -> book module (task 0261 round 3).

Door43's ``<lang>_obs-tn`` and ``<lang>_obs-tq`` hold ``content/<SS>/<FF>.md``: story SS, frame FF (``00`` is the
story title in the notes). Each file is a list of ``# heading`` + text pairs (the phrase and its note in
translationNotes, a question and its answer in translationQuestions). The module is a book with one section per
story, each frame under its own ``<h3>``, linked to the story's Bible passage like the OBS module itself.
"""
import json
import os
import re

from . import books, fetch, identity, links, markdown_html, schema
from .obs import load_references

_FILE_RE = re.compile(r'content/(\d{2})/(\d{2})\.md$')
_H1_RE = re.compile(r'^#\s+(.*?)\s*#*\s*$')


def _prep(md):
    """'# phrase' lines become bold lines, so the note text is not rendered as headings."""
    out = []
    for ln in md.replace('\r\n', '\n').split('\n'):
        m = _H1_RE.match(ln) if not ln.startswith('##') else None
        if m:
            out.extend(['', '**%s**' % m.group(1).strip().replace('*', ''), ''])
        else:
            out.append(ln)
    return '\n'.join(out)


_FRAME_LINK_MD = re.compile(r'\]\((\d{1,2})/(\d{1,2})\)')


def _frame_links(md):
    """``[01:11](01/11)`` (story/frame in the same repo) -> a marker the book-link rewrite below completes."""
    return _FRAME_LINK_MD.sub(lambda m: '](#obs-frame-%02d-%02d)' % (int(m.group(1)), int(m.group(2))), md)


def _title_of(md):
    for ln in md.replace('\r\n', '\n').split('\n'):
        m = _H1_RE.match(ln)
        if m:
            return m.group(1).strip()
    return None


def build(archive, source_row, out_dir, registry=None, titles=None, **_):
    """Build ``book_OBSTN-xx.db`` / ``book_OBSTQ-xx.db``; ``titles`` is {story: title} from the OBS module."""
    kind = source_row['kind']
    manifest = archive.manifest() if archive.exists('manifest.yaml') else {}
    license_text = archive.read_text('LICENSE.md') if archive.exists('LICENSE.md') else None
    info = identity.build_module_info(manifest, kind, source_row, license_text, fetch.sha256_file(archive.path))
    refs_by_story = load_references()
    reg = registry or links.Registry()

    stories = {}
    for name in archive.names('content/'):
        m = _FILE_RE.search(name)
        if m:
            stories.setdefault(int(m.group(1)), {})[int(m.group(2))] = name
    skipped = {}
    sections = []  # (story, title, html)
    stats = {}
    linked = {}
    for n in sorted(stories):
        if not 1 <= n <= 50:
            skipped['story_out_of_range'] = skipped.get('story_out_of_range', 0) + 1
            continue
        parts, own_title = [], None
        for f in sorted(stories[n]):
            md = archive.read_text(stories[n][f])
            if f == 0:
                own_title = _title_of(md)
            if not md.strip():
                skipped['empty_file'] = skipped.get('empty_file', 0) + 1
                continue
            html = markdown_html.render(_prep(_frame_links(md)))
            res = links.resolve_links(html, reg)
            links.merge_stats(stats, res.stats)
            body = re.sub(r'href="#obs-frame-(\d\d)-(\d\d)"',
                          lambda m: 'href="#section-%d" class="book-link" data-module="%s"' % (int(m.group(1)), info['module_uuid']),
                          res.html)
            parts.append('<h3 id="frame-%02d">%d:%d</h3>\n%s' % (f, n, f, body))
        if not parts:
            skipped['empty_story'] = skipped.get('empty_story', 0) + 1
            continue
        title = (titles or {}).get(n) or own_title or str(n)
        sections.append((n, title, '\n'.join(parts), sorted(stories[n])))
        linked[n] = refs_by_story.get(n, [])

    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, identity.file_name(kind, source_row['lang']))
    conn = schema.create_db(path, 'book', overwrite=True)
    meta = info.pop('metadata')
    n_links = 0
    with conn:
        schema.insert_module_info(conn, 'book', metadata=meta, **{k: v for k, v in info.items() if k != 'module_type'})
        for n, title, html, frames in sections:
            words = len(re.sub(r'<[^>]+>', ' ', html).split())
            cur = conn.execute(
                'INSERT INTO book_section (parent_section_id, section_number, sort_order, title, content, word_count,'
                ' metadata) VALUES (NULL, ?, ?, ?, ?, ?, ?)',
                (str(n), n, title, html, words, json.dumps({'frames': ['%02d' % f for f in frames]})))
            sid = cur.lastrowid
            for i, (a, b) in enumerate(linked[n]):
                conn.execute("INSERT INTO verse_link (source_type, source_id, verse_id_start, verse_id_end, link_type,"
                             " sort_order) VALUES ('book_section', ?, ?, ?, 'reference', ?)", (sid, a, b, i))
                n_links += 1
    conn.close()
    missing = sorted(set(range(1, 51)) - {s[0] for s in sections})
    return {'kind': kind, 'module': path, 'abbreviation': info['abbreviation'], 'uuid': info['module_uuid'],
            'sections': len(sections), 'frames': sum(len(s[3]) for s in sections), 'verse_links': n_links,
            'missing_stories': missing, 'skipped': skipped, 'links': stats}
