# Hindi modules (task 0261)

Hindi is the first language after wave 1 (`scripts/languages/wave2-hi.json`; build, verify and catalog with the wave 1 tools: `--config scripts/languages/wave2-hi.json`). Nothing here is signed or published. This file is the licence dossier, the source survey and the build record.

## Modules

Default Bible: **IRV Hindi** (`bible_irv_hi`). The Indian Revised Version keeps the wording of the traditional Hindi Old Version (names such as उत्पत्ति, यूहन्ना, प्रकाशितवाक्य), is CC BY-SA 4.0 from its copyright holder, and is complete (66 books). The Open Hindi Contemporary Version is modern and uses non-traditional names (योहन, मार्कास, याहवेह), so it is the second Bible, not recommended by default.

| module_id | abbreviation | content | source | licence | content version | entries |
|---|---|---|---|---|---|---|
| `bible_irv_hi` | IRV-HI | IRV Hindi, 66 books | eBible `hin2017eb` (SWORD) | CC BY-SA 4.0, © 2017-2019 Bridge Connectivity Solutions Pvt. Ltd. | 14.51 | 31,102 verses |
| `bible_ohcv` | OHCV | Open Hindi Contemporary Version | eBible `hincv2019eb` (SWORD) | CC BY-SA 4.0, © 1978-2019 Biblica, Inc. | 4.19 | 31,086 verses |
| `dictionary_tw_hi` | TW-HI | translationWords | Door43 `translationCore-Create-BCS/hi_tw` v8 | CC BY-SA 4.0 | v8 | 1,048 articles |
| `commentary_tn_hi` | TN-HI | translationNotes (34 books) | Door43 `translationCore-Create-BCS/hi_tn` v9 | CC BY-SA 4.0 | v9 | 1,003 entries (3,516 notes) |
| `quiz_tq_hi` | TQ-HI | translationQuestions (33 books) | Door43 `translationCore-Create-BCS/hi_tq` v8 | CC BY-SA 4.0 | v8 | 5,314 questions |
| `book_obs_hi` | OBS-HI | Open Bible Stories | Door43 `Door43-Catalog/hi_obs` v8.3 | CC BY-SA 4.0 | v8.3 | 50 stories + front/back matter (52 sections) |
| `commentary_irv_notes_hi` | IRV-NOTES-HI | the IRV's own book introductions and footnotes (new) | eBible `hin2017_usfm.zip` | CC BY-SA 4.0, © Bridge Connectivity Solutions | hin2017-2023-04-11 | 66 introductions, 2,938 verse entries (2,956 notes) |

Starter pack `starter-hi`: `bible_irv_hi` + `dictionary_tw_hi` (about 3.4 MB). Catalog `OFFICIAL-HI` (`modules/hi/catalog.json`), unsigned, listed in an unsigned `index.json` with the English catalog.

The sha256 of each `.db` (the catalog `checksum`) is in `README.txt` next to the copies in `/media/sf_Tasks/output/BibleModules/hi/`.

## Licence dossier

Every row names where the licence was read and when (2026-12-09). "Verified" means read at the source named, not at a mirror.

| module | licence evidence | attribution carried in the module | notes |
|---|---|---|---|
| IRV-HI | `copr.htm` inside https://ebible.org/Scriptures/hin2017_usfm.zip (eBible's copyright page for hin2017): "copyright © 2017, 2018, 2019 Bridge Connectivity Solutions ... made available ... under the Creative Commons Attribution Share-Alike license 4.0 ... permission to share and redistribute ... and to make reasonable revisions and adaptations", provided the copyright and source are kept, changes are indicated, and the same licence is used. eBible `translations.csv`: Redistributable True. The Door43 release `Door43-Catalog/hi_irv` v12 (BCS) is also CC BY-SA 4.0. | `columns.copyright`, `license_spdx = CC-BY-SA-4.0`, `license_url`, `metadata.attribution` ("Indian Revised Version (IRV) Hindi, (c) 2017, 2018, 2019 Bridge Connectivity Solutions Pvt. Ltd., CC BY-SA 4.0 ... ebible.org/find/details.php?id=hin2017"), `metadata.modifications`, `metadata.notices` | SWORD conf `hin2017eb` v14.51 (Haiola, 2026-12-07) from source files dated 2023-04-11. Footnotes and introductions are not in this module; they are in IRV-NOTES-HI. |
| OHCV | `copr.htm` inside https://ebible.org/Scriptures/hincv_usfm.zip: "Biblica(R) Open Hindi Contemporary Version, Copyright (c) 1978, 2009, 2016, 2019 by Biblica, Inc.", CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Condition: a modified copy or translation (the app's database is a derivative) must remove the Biblica(R) trademark, indicate changes, and say "The original work by Biblica, Inc. is available for free at www.biblica.com and open.bible." | as above, plus `metadata.trademark_removed`; the override `forbid_text` check rejects any (R) or TM sign in the module | Name is shown as "Open Hindi Contemporary Version" without the trademark symbol. |
| TW-HI, TN-HI, TQ-HI | `manifest.yaml` `rights: CC BY-SA 4.0`, `publisher: BCS`, `creator: BCS` in each release zip; `LICENSE.md` in each repo is the CC BY-SA 4.0 text, attribution "Original work available at https://door43.org/". English sources: unfoldingWord translationWords/Notes/Questions, CC BY-SA 4.0. | `metadata.attribution`, `metadata.door43` (owner, repo, tag, release zip sha256, source versions), `metadata.modifications`, `metadata.notices` ("The licensor does not endorse this module or its use.") | tN manifest `checking_level: 1` (not independently checked), tW and tQ level 3. |
| OBS-HI | `manifest.yaml` `rights: CC BY-SA 4.0`, publisher BCS, creator Door43 World Missions Community, `checking_level: 3`; `LICENSE.md` CC BY-SA 4.0. | as above | Story images are not imported. |
| IRV-NOTES-HI | Same page and licence as IRV-HI; the introductions and footnotes are part of the same USFM publication. | `metadata.attribution`, `metadata.modifications`, `metadata.source` (url + zip sha256) | Extraction and format conversion only. |

Pinned sources (a changed upstream file stops the build; sha256 of the downloaded zip):

- `hin2017eb.zip` 89234df44217ef1d3d0735766d4b57a41c5f107ae73cfa319ac4682e34be194d
- `hincv2019eb.zip` b1c58416f60d759cd66e27217124c5b9135c1f94620b7f4c4de935f64b222cc7
- `hin2017_usfm.zip` 94793c35e1b42e3f7a02c03ab7863234a9cf3e19b6610f61d1fa9104266a25e3 (the IRV introductions and footnotes, and the second copy for the spot checks)
- `hincv_usfm.zip` 4b82d2d964ac331c2fd82b5257f5913aef80215006a5ebecf8eaf8fa5bbb857f (second copy)
- the Door43 release zips: `tools/import/door43/data/sources.json`

The English KJV reference used by the checks was re-pinned in `wave2-hi.json` to the currently published file (`f426aa44...0424`); the pin in `wave1.json` (`e39bbaf2...`) no longer matches the published KJV, which was rebuilt on 2026-12-09.

Doctrine: the Bibles are mainstream evangelical translations (BCS/IRV, Biblica). tW, tN, tQ and OBS are translations of unfoldingWord's English resources and share their statement of faith; no Hindi reader has reviewed them (the human decides whether to ask for a native review of tN, which is the least checked).

## Source survey

Searched 2026-12-09: Door43 catalog (`git.door43.org/api/v1/catalog/search?lang=hi`), eBible `translations.csv`, CrossWire `mods.d` (the SWORD module list), Hindi Wikisource, archive.org.

| candidate | licence / status found | decision |
|---|---|---|
| eBible `hin2017` IRV 2019 | CC BY-SA 4.0, redistributable | **built, default** |
| eBible `hincv` Open Hindi CV (Biblica) | CC BY-SA 4.0, redistributable | **built** |
| Door43 `hi_tw` v8 | CC BY-SA 4.0 | **built** |
| Door43 `hi_tn` v9 (34 books) | CC BY-SA 4.0, checking level 1 | **built** (flagged) |
| Door43 `hi_tq` v8 (33 books) | CC BY-SA 4.0 | **built** |
| Door43 `hi_obs` v8.3 | CC BY-SA 4.0 | **built** |
| IRV's own introductions and footnotes (USFM) | CC BY-SA 4.0, same as IRV | **built** (new module, 2,938 verse entries) |
| Door43 `hi_irv` v12 (aligned IRV, Strong's) | CC BY-SA 4.0 | **not built.** It is a different edition of the text (2021): only 65.2% of verses equal the eBible 2019 IRV, word-alignment covers 66.3% of words (342,002 Strong's rows), the .db is 70 MB (20.7 MB gzipped). Built and compared with `door43.py compare` as a test. TODO: the human decides whether Hindi Strong's data is worth a second IRV edition. |
| Door43 `hi_ulb` v5 (2018), `hi_iev` v6 (2021) | CC BY-SA 4.0 on the repo, but the manifests list the source as "Holy Bible in Hindi: 1950" (`hbh`), and John 3:16 in the ULB is the traditional Old Version wording. The licence of that 1950 text is not shown, so the CC BY-SA claim cannot be verified. | **rejected**: provenance unclear. TODO: the human decides (it would need the Bible Society of India's permission or a statement). IEV is also 10 MB. |
| Door43 `hi_udb` v5.7 (Unlocked Dynamic Bible) | CC BY-SA 4.0, translated from the English UDB (clean provenance) | **not built**: a translators' dynamic paraphrase, no importer for non-aligned Bibles, and a third Bible adds little. Easy to add later. |
| Door43 `hi_glt` / `hi_gst` v8 (BCS, 2025) | CC BY-SA 4.0 | **rejected for now**: only 33 of 66 books (NT plus Ruth, Ezra, Nehemiah, Esther, Obadiah, Jonah), a work in progress. |
| Door43 `hi_obs-tn` v11.2, `hi_obs-tq` v8.2 | CC BY-SA 4.0 | **deferred**: notes and questions for the 50 stories, but the importers do not read the OBS layout (`content/NN/NN.md`). A follow-up task could add them (about 1 importer each). |
| Door43 `hi_ta` v7 (translationAcademy) | CC BY-SA 4.0 | **deferred**: translator training manual (996 files); the tW/tN links to it are removed by the importer. |
| Door43 `hi_twl` v6 (translationWords links) | CC BY-SA 4.0 | **rejected**: link tables for translation tools, no reader content. |
| eBible `hin2010` (Easy Reading Version, WBTC) | Copyright 1992-2010 World Bible Translation Center, Redistributable False | **rejected**: not free. |
| CrossWire `HinERV` (same ERV) | "Copyrighted; Permission to distribute granted to CrossWire" | **rejected**: not redistributable by us. |
| CrossWire `UrduGeoDeva` | Urdu in Devanagari script (Geolink), copyrighted, permission to CrossWire only | **rejected**: not Hindi, not free. |
| Hindi Old Version (Bible Society of India, 1955/1959) | still under copyright | **not used** (as the spec says). No free licence found. |
| Hindi Wikisource | 10 hits for बाइबल, none a Bible or commentary | **rejected**: nothing there. |
| archive.org: Bowley's Hindui Bible (1834, `holybibletransla01bowl`, `holybibletransla02bowl`), Martyn's Hindoostanee NT (1817, `newtestamenttran00mart`), NT in Hindi (1846), "Substance of the Bible in Hindi verse" (1873) | public domain by age, but page scans only, archaic orthography and wording | **rejected**: unusable without OCR and proofreading, and the language is not what a reader today uses. TODO: the human decides if a historic text is wanted. |
| archive.org `TheGospelAccordingToPaulRomansHindiVersion` | CC BY-NC-ND 3.0 | **rejected**: NonCommercial/NoDerivatives, and not a mainstream source. |

No public-domain Hindi commentary or dictionary was found in these sources. YouVersion, Bible.is and the Bible Society's own apps carry the Old Version under licence and were not considered.

## Verification record

Reports in the build work dir (`build/verify/<module>.md`, `catalog-hi.md`); the app is the Bible checkout `98b5995`.

- `scripts/modules/validate-module.js`: **all seven modules pass** (round 2). `scripts/lib/content-digest.js` now hashes columns in the app's order (`contentDigest.ts`: prose columns first, then the other indexed ones; this changes dictionary, book and devotional). The Hindi modules already carried the app's digest, so none of them changed and their sha256 are the same.
- **English modules whose digest changes under the new order** (checked 2026-12-09 by downloading each published module and running the validator; nothing was rebuilt or published): all 52 published dictionary, book and devotional modules mismatch, because they carry the old order. Dictionaries (25): 2babdict, abbottsmith, abbottsmithstrongs, amtract, bdbglosses_strongs, cawdrey, cbc, dodson, easton, hitchcock, isbe, mlstrong, nave, oshm, packard, robinson, saoa, smith, strongsgreek, strongshebrew, tcr, torrey, webster1806, webster1828, webster1913. Books (25): baptistconfession1689, concord, darknightofthesoul, embreality, enoch, finney, heretics, imitation, institutes, jcrholiness, jeaffections, jesermons, jochrist, jocommgod, joglory, jomortsin, josephus, jubilees, lawgospel, orthodoxy, passion, pilgrim, practice, summa, westminster. Devotionals (2): daily, sme. Bible, commentary, topical and xref modules do not change. Of the local rebuilt copies in `output/BibleModules/` (not published), 4 dictionaries still mismatch (amtract, easton, strongsgreek, strongshebrew); the rest of the dictionaries and devotionals there already match the app's order.
- `verify-module.js`: IRV-HI, OHCV and TQ-HI PASS; TW-HI, TN-HI, OBS-HI and IRV-NOTES-HI WARN only on links (reference-like strings the Hindi reference engine does not recognise: bare "और 19:20" style numbers, one-letter abbreviations such as "यो." that could mean John, Joel or Jonah).
- `verify-catalog.js`: `index.json` and `catalog hi` PASS (checksums, sizes, licence fields, sample text John 3:16, `parseStarterPacks`, `.biblepack`).
- Verse coverage against the KJV: IRV-HI 31,102 of 31,102 (0 missing, 0 extra); OHCV 31,086 (the 16 missing are verse bridges in the source, `\v a-b`, stored on the first verse; listed in `wave2-hi.json` `expected_missing`). IRV is NRSV-numbered in SWORD and mapped by libsword to KJV; no verse is extra.
- Text exactness: the Devanagari is stored as the source has it (no normalisation; all text is NFC already). A full comparison with the USFM text (markers stripped) found 99.98% of IRV verses and 99.73% of OHCV verses equal ignoring whitespace; the IRV's 5 differences are 3 John 1:14-15, Song 7:1, Rev 12:18 and 13:1 (renumbering), the OHCV's 85 are in verses where NRSV numbering is mapped to KJV. Not audited verse by verse. Spot checks against the USFM (7 fixed + 13 seeded verses) are identical.
- Spellings differ between the two Bibles (IRV "अनन्त जीवन", OHCV "अनंत जीवन"); search folding of anusvara/nasal-consonant and nukta variants belongs to the app (task 0262).

## Repairs of source defects

- `hi_tq` v8: 13 questions end in a literal `\t` (a backslash and a t); the importer (`unescape_tsv`) now turns it into a space.
- `hi_tw` v8, entry पुत्र (id 185): a mojibake sequence `â€š` (U+201A read as Windows-1252) after a question mark is removed by `scripts/languages/fix-text.js` (`text_fixes` in `wave2-hi.json`; recorded in `module_info.metadata.text_fixes`). The tool stops the build if the text is not found, so a corrected upstream release is noticed.

## Hindi book names

`scripts/data/reference-locale-hi.json` is a complete `hi` locale file in the Bible app's reference-engine format (`packages/core/src/Reference/locales/<tag>.json`; `status: draft`, 66 books with long, medium and short names and aliases, ordinals, "अध्याय"/"पद" suffixes). Source: the IRV `\h`, `\toc1` and `\toc3` headings (traditional Old Version names), alternates from the OHCV headings, and a few hand-added spellings (`tools/import/hindi/gen-book-names.py` regenerates it). Each name parses back to its own book through the app's engine; foldMarks is false because folding vowel signs makes the John abbreviation यूह. equal the Joshua abbreviation यहो. 0262 can copy it to `locales/hi.json` and add `hi.cases.json`.

## How to rebuild

```bash
export BIBLE_REPO=<a Bible checkout with @bible/core built> W=<scratch dir>
make -C tools/import/sword/common && make -C tools/import/sword/bible
npm ci   # sqlite3, for scripts/modules/validate-module.js
node scripts/languages/build.js --work $W/build --config scripts/languages/wave2-hi.json
node scripts/languages/verify-module.js --work $W/build --config scripts/languages/wave2-hi.json
node scripts/languages/build-catalogs.js --work $W/build --config scripts/languages/wave2-hi.json
node scripts/languages/verify-catalog.js --work $W/build --config scripts/languages/wave2-hi.json
```

Converter changes made for Hindi: `link-references.js --locale-file` (a locale the app does not ship yet), `build.js` kinds `irv_notes` and `text_fixes`, `fix-text.js`, the Devanagari rule in `verify-module.js`, the `hi` entry in `verify-catalog.js`, `unescape_tsv` in the Door43 importer, `tools/import/hindi/` (book names, IRV notes).
