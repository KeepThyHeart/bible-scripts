#!/usr/bin/env python3
"""Fill the Hebrew lemma (Hebrew script) into a converted StrongsHebrew module.

The SWORD StrongsHebrew module (public domain, Strong 1890) carries only the
transliteration and pronunciation, so `dictionary_entry.word` ends up equal to
the entry key ("00430") and the app can show no Hebrew script (B-179, B-190).
The Open Scriptures Hebrew Lexicon's HebrewStrong.xml has the lemma for every
Strong's number H1..H8674. This script sets `word` to that lemma and records
the attribution CC BY 4.0 requires in module_info.

    add-hebrew-lemmas.py --db dictionary_strongshebrew.db --xml HebrewStrong.xml

Idempotent. Only `word` and the provenance fields change: the definition text
(which the app parses for transliteration/pronunciation) is left untouched.
`word` is part of the content digest, so `content_sha256` is recomputed (the
canonical formula of scripts/lib/content-digest.js, uncompressed modules only).
Pass `--content-version X` to record a new `module_info.content_version`.
The XML is treated as data and parsed with the standard library only.

The app reads this with no change: its Hebrew lemma fallback asks `StrongsHebrew`
first and takes the first Hebrew-script run of `dictionary_entry.word`
(apps/desktop/src/ui/services/interlinearLemma.ts). Pinned source of the 0253
build: openscriptures/HebrewLexicon commit 21c9add13bc727d3a951361778e97e3ff7afd1ce.

Source:  https://github.com/openscriptures/HebrewLexicon (HebrewStrong.xml)
Licence: Creative Commons Attribution 4.0 International; "For attribution
         purposes, credit the Open Scriptures Hebrew Bible Project." The text of
         Strong's dictionary itself remains in the public domain.
"""
import argparse
import hashlib
import json
import sqlite3
import sys
import xml.etree.ElementTree as ET

NS = "{http://openscriptures.github.com/morphhb/namespace}"
NOTICE = ("Hebrew lemmas (the word column): Open Scriptures Hebrew Bible Project, "
          "Hebrew Lexicon HebrewStrong.xml, CC BY 4.0 "
          "(https://creativecommons.org/licenses/by/4.0/), "
          "https://github.com/openscriptures/HebrewLexicon. "
          "Strong's dictionary text: public domain.")


def content_sha256(db):
    """Port of computeContentSha256 for dictionary_entry (word, definition, usage_notes), no compression."""
    h = bytearray()
    for row in db.execute("select entry_id, word, definition, usage_notes from dictionary_entry order by entry_id"):
        h += int(row[0]).to_bytes(8, "little")
        for v in row[1:]:
            if v is None:
                h += b"\x00"
            else:
                b = v.encode("utf-8") if isinstance(v, str) else bytes(v)
                h += b"\x01" + len(b).to_bytes(8, "little") + b
    h += b"\x1e"
    return hashlib.sha256(bytes(h)).hexdigest()


def load_lemmas(path):
    out = {}
    for e in ET.parse(path).getroot().findall(NS + "entry"):
        eid, w = e.get("id", ""), e.find(NS + "w")
        if eid[:1] == "H" and eid[1:].isdigit() and w is not None and (w.text or "").strip():
            out[int(eid[1:])] = w.text.strip()
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", required=True)
    ap.add_argument("--xml", required=True)
    ap.add_argument("--content-version", help="new module_info.content_version")
    a = ap.parse_args()
    lemmas = load_lemmas(a.xml)
    if len(lemmas) < 8000:
        sys.exit(f"only {len(lemmas)} lemmas in {a.xml}; refusing")
    db = sqlite3.connect(a.db)
    if (db.execute("select compression from module_info").fetchone() or ["none"])[0] not in (None, "", "none"):
        sys.exit("compressed module: content_sha256 recompute is not supported here")
    done = 0
    with db:
        for eid, key in db.execute("select entry_id, entry_key from dictionary_entry").fetchall():
            k = key.strip().lstrip("Hh")
            if k.isdigit() and int(k) in lemmas:
                db.execute("update dictionary_entry set word=? where entry_id=?", (lemmas[int(k)], eid))
                done += 1
        row = db.execute("select copyright, metadata from module_info").fetchone()
        copyright_, meta = row
        if NOTICE not in (copyright_ or ""):
            copyright_ = ((copyright_ + " | ") if copyright_ else "") + NOTICE
        m = json.loads(meta) if meta else {}
        m["lemma_source"] = {"name": "Open Scriptures Hebrew Lexicon (HebrewStrong.xml)",
                             "license": "CC-BY-4.0",
                             "url": "https://github.com/openscriptures/HebrewLexicon"}
        m["component_licenses"] = {"text": "PD", "hebrew_lemmas": "CC-BY-4.0"}
        m["attribution"] = ("Hebrew lemmas: Open Scriptures Hebrew Bible Project (CC BY 4.0), "
                            "https://github.com/openscriptures/HebrewLexicon")
        db.execute("update module_info set copyright=?, metadata=?", (copyright_, json.dumps(m, ensure_ascii=False)))
        # Both licences apply at once (the lexicon text AND the CC BY 4.0 Hebrew headwords).
        spdx = (db.execute("select license_spdx from module_info").fetchone()[0] or "")
        if "CC-BY-4.0" not in spdx:
            db.execute("update module_info set license_spdx=?", ((spdx + " AND CC-BY-4.0") if spdx else "CC-BY-4.0",))
        if a.content_version:
            db.execute("update module_info set content_version=?", (a.content_version,))
        db.execute("update module_info set content_sha256=?", (content_sha256(db),))
    print(f"lemmas loaded: {len(lemmas)}; entries updated: {done}")
    print("content_sha256:", db.execute("select content_sha256 from module_info").fetchone()[0])
    print("content_version:", db.execute("select content_version from module_info").fetchone()[0])


if __name__ == "__main__":
    main()
