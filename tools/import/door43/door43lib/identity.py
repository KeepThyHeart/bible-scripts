"""Module identity and module_info content from a Door43 manifest (design section 6)."""
import importlib.util
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
_OVERRIDES_PY = os.path.join(HERE, '..', '..', 'sword', 'bible', 'apply-module-overrides.py')

_mod = None


def _overrides_module():
    global _mod
    if _mod is None:
        spec = importlib.util.spec_from_file_location('apply_module_overrides', os.path.abspath(_OVERRIDES_PY))
        _mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(_mod)
    return _mod


def deterministic_uuid(identity_key):
    """The rule of apply-module-overrides.py / sword_common.cpp (imported, not copied)."""
    return _overrides_module().deterministic_uuid(identity_key)


def module_uuid(module_type, abbreviation, language):
    return deterministic_uuid(f'{module_type}:{abbreviation.lower()}:{language}')


KIND_INFO = {
    'tw': dict(module_type='dictionary', prefix='TW', english='translationWords'),
    'tn': dict(module_type='commentary', prefix='TN', english='translationNotes'),
    'tq': dict(module_type='quiz', prefix='TQ', english='translationQuestions'),
    'obs': dict(module_type='book', prefix='OBS', english='Open Bible Stories'),
    # Notes and questions for the 50 stories (task 0261): books of one section per story.
    'obs-tn': dict(module_type='book', prefix='OBSTN', english='Open Bible Stories Translation Notes'),
    'obs-tq': dict(module_type='book', prefix='OBSTQ', english='Open Bible Stories Translation Questions'),
}

# The English work each kind translates, and the credit its LICENSE.md asks for. unfoldingWord's licences ask a
# derivative or translation to drop the unfoldingWord(R) trademark, so the names below carry no (R) sign.
UPSTREAM = {
    'tw': dict(name='unfoldingWord translationWords', holder='unfoldingWord',
               credit='Original work available at https://door43.org/.'),
    'tn': dict(name='unfoldingWord translationNotes', holder='unfoldingWord',
               credit='Original work available at https://door43.org/.'),
    'tq': dict(name='unfoldingWord translationQuestions', holder='unfoldingWord',
               credit='Original work available at https://door43.org/.'),
    'obs': dict(name='unfoldingWord Open Bible Stories', holder='unfoldingWord',
                credit='The original work by unfoldingWord is available from https://openbiblestories.org.'),
    'obs-tn': dict(name='unfoldingWord Open Bible Stories Translation Notes', holder='unfoldingWord',
                   credit='Original work available at https://door43.org/.'),
    'obs-tq': dict(name='unfoldingWord Open Bible Stories Translation Questions', holder='unfoldingWord',
                   credit='Original work available at https://door43.org/.'),
}
LICENSE_SPDX = 'CC-BY-SA-4.0'
LICENSE_URL = 'https://creativecommons.org/licenses/by-sa/4.0/'


def iso639_1(door43_lang):
    """'es-419' -> 'es', 'pt-br' -> 'pt'."""
    return door43_lang.split('-')[0].lower()


def abbreviation(kind, door43_lang):
    return f"{KIND_INFO[kind]['prefix']}-{iso639_1(door43_lang).upper()}"


def file_name(kind, door43_lang):
    return f"{KIND_INFO[kind]['module_type']}_{abbreviation(kind, door43_lang)}.db"


def copyright_line(license_text):
    """The first ``Copyright ©`` line of LICENSE.md (markdown emphasis stripped), else None."""
    for line in (license_text or '').splitlines():
        t = re.sub(r'[*_`]', '', line).strip()
        if re.match(r'(?i)copyright\s*(©|\(c\))', t):
            return t
    return None


def _source_version(dc):
    for src in dc.get('source') or []:
        if isinstance(src, dict) and src.get('version'):
            return 'English version %s' % src['version']
    return None


def default_attribution(title, dc, owner, repo, tag, kind='tw'):
    """Credit line from manifest.yaml when LICENSE.md has no ``Copyright (c)`` line.

    Names the translating organisation, the Door43 release, the English work it translates (and that work's
    rights holder) and the credit the licence asks for. Before task 0261 round 3 this said "based on unfoldingWord
    translationWords" for every kind.
    """
    who = [x for x in (dc.get('creator'), dc.get('publisher')) if x]
    who = list(dict.fromkeys(who))
    by = (' by ' + ' / '.join(who)) if who else ''
    up = UPSTREAM[kind]
    ver = _source_version(dc)
    src = up['name'] + (' (%s)' % ver if ver else '')
    return (f'{title}{by}, Door43 {owner}/{repo} {tag}, licensed CC BY-SA 4.0; a translation of {src}, '
            f"(c) {up['holder']}, CC BY-SA 4.0. {up['credit']}").replace('(c)', '\u00a9')


def default_copyright(dc, kind='tw'):
    """The ``copyright`` column for a Door43 module whose LICENSE.md names no copyright holder."""
    up = UPSTREAM[kind]
    who = [x for x in (dc.get('creator'), dc.get('publisher')) if x]
    who = ' / '.join(dict.fromkeys(who))
    mine = ('Translation by %s. ' % who) if who else ''
    return f"{mine}Original work \u00a9 {up['holder']}. CC BY-SA 4.0."


def year_from_issued(issued):
    m = re.match(r'(\d{4})', str(issued or ''))
    return int(m.group(1)) if m else 0


def build_module_info(manifest, kind, source, license_text=None, zip_sha256=None):
    """module_info column dict (plus ``metadata`` dict) for a tW/tN/tQ/OBS module.

    ``source`` is a sources.json row. ``manifest`` is the parsed manifest.yaml.
    """
    info = KIND_INFO[kind]
    dc = (manifest or {}).get('dublin_core', {})
    lang = dc.get('language', {}) or {}
    d43 = source.get('door43_lang') or lang.get('identifier') or source['lang']
    code = iso639_1(source.get('lang') or d43)
    abbr = abbreviation(kind, code)
    title = dc.get('title') or info['english']
    cr = copyright_line(license_text)
    owner, repo, tag = source['owner'], source['repo'], source['tag']
    # CC BY-SA needs credit even when LICENSE.md names no copyright holder
    # (pt-br_tw, ru_tw): credit the manifest's creator and publisher instead.
    credit = cr or default_attribution(title, dc, owner, repo, tag, kind)
    mods = ('Converted from Door43 %s %s to the Bible app module format: Markdown to HTML, links resolved, '
            'verse numbering mapped to KJV, images and translationAcademy links removed' % (repo, tag))
    metadata = {
        'derivative': True,
        'door43_language': d43,
        'content_format': 'html',
        'attribution': credit,
        'modifications': mods,
        'notices': 'The licensor does not endorse this module or its use.',
        'door43': {'owner': owner, 'repo': repo, 'tag': tag, 'zip_sha256': zip_sha256,
                   'manifest_version': dc.get('version'), 'sources': dc.get('source', [])},
    }
    cols = {
        'module_uuid': module_uuid(info['module_type'], abbr, code),
        'module_type': info['module_type'],
        'abbreviation': abbr,
        'full_name': f"{title} ({info['english']})",
        'author': dc.get('creator'),
        'publisher': dc.get('publisher'),
        'year_published': year_from_issued(dc.get('issued')),
        'description': dc.get('description'),
        'language_code': code,
        'right_to_left': 1 if lang.get('direction') == 'rtl' else 0,
        'content_version': tag,
        'copyright': cr or default_copyright(dc, kind),
        'license_spdx': LICENSE_SPDX,
        'license_url': LICENSE_URL,
        'source_url': f'https://git.door43.org/{owner}/{repo}/releases/tag/{tag}',
        'versification': 'kjv-english',
        'metadata': metadata,
    }
    return cols
