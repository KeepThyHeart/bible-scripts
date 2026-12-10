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
| `book_obs_tn_hi` | OBSTN-HI | Open Bible Stories translation notes (round 3, new) | Door43 `Door43-Catalog/hi_obs-tn` v11.2 | CC BY-SA 4.0 | v11.2 | 50 stories, 632 frame sections |
| `book_obs_tq_hi` | OBSTQ-HI | Open Bible Stories translation questions (round 3, new) | Door43 `Door43-Catalog/hi_obs-tq` v8.2 | CC BY-SA 4.0 | v8.2 | 50 stories, 501 frame sections |
| `bible_irv_hi_aln` | IRV-HI-ALN | "IRV 2021 (with Strong's)" / "IRV 2021 (स्ट्रॉन्ग नंबर सहित)": the 2021 edition, wording differs from IRV-HI in many verses, Strong's on about two thirds of words; optional, kept in the catalog, not in the starter pack (round 4) | Door43 `Door43-Catalog/hi_irv` v12 (aligned USFM) | CC BY-SA 4.0 (see provenance note) | door43-v12 | 31,102 verses, 342,002 Strong's rows |

Starter pack `starter-hi`: `bible_irv_hi` + `dictionary_tw_hi` (about 3.4 MB). Round 3 added three catalog modules (10 in all); none joins the starter pack. Catalog `OFFICIAL-HI` (`modules/hi/catalog.json`), unsigned, listed in an unsigned `index.json` with the English catalog.

The sha256 of each `.db` (the catalog `checksum`) is in `README.txt` next to the copies in `/media/sf_Tasks/output/BibleModules/hi/` (all ten rebuilt in round 3, so the round 2 values are superseded).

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
| Door43 `hi_irv` v12 (aligned IRV, Strong's) | CC BY-SA 4.0 (manifest `rights`) | **built in round 3 as `bible_irv_hi_aln`, optional, not recommended.** A different edition of the text (2021): only 65.2% of verses equal the eBible 2019 IRV; word alignment covers 66.3% of words (342,002 Strong's rows); 68 MB installed, 18.2 MB download (the English KJV with Strong's is 18.4 MB). Same source note as the IRV (see the provenance audit). |
| Door43 `hi_ulb` v5 (2018), `hi_iev` v6 (2021) | CC BY-SA 4.0 on the repo, but the manifests list the source as "Holy Bible in Hindi: 1950" (`hbh`), and John 3:16 in the ULB is the traditional Old Version wording. The licence of that 1950 text is not shown, so the CC BY-SA claim cannot be verified. | **rejected**: provenance unclear. TODO: the human decides (it would need the Bible Society of India's permission or a statement). IEV is also 10 MB. |
| Door43 `hi_udb` v5.7 (Unlocked Dynamic Bible) | CC BY-SA 4.0, translated from the English UDB (clean provenance) | **not built**: a translators' dynamic paraphrase, no importer for non-aligned Bibles, and a third Bible adds little. Easy to add later. |
| Door43 `hi_glt` / `hi_gst` v8 (BCS, 2025) | CC BY-SA 4.0 | **rejected for now**: only 33 of 66 books (NT plus Ruth, Ezra, Nehemiah, Esther, Obadiah, Jonah), a work in progress. |
| Door43 `hi_obs-tn` v11.2, `hi_obs-tq` v8.2 | CC BY-SA 4.0, checking level 3 | **built in round 3** (`tools/import/door43/door43lib/obs_help.py`): one book per resource, one section per story, frames as sub-headings, linked to each story's Bible passage like OBS-HI. |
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

## Provenance audit (round 3, 2026-12-09)

What each module's public text said before, what it says now, and where the rights come from. "Rights holder" is as the source states it; nothing here is legal advice.

| module | source URL | licence (read at) | rights holder (as stated) | what was wrong | what the module and catalog say now |
|---|---|---|---|---|---|
| IRV-HI | https://ebible.org/Scriptures/hin2017_usfm.zip (`copr.htm`); https://ebible.org/find/details.php?id=hin2017 | CC BY-SA 4.0, eBible copyright page | (c) 2017, 2018, 2019 Bridge Connectivity Solutions (BCS) | The catalog `attribution` showed only the converter note ("Converted from the SWORD module..."), not the rights credit. **Open point:** the Door43 manifest of the same IRV (`hi_irv` v12) lists its source text as "Holy Bible in Hindi: 1950" (`hbh`) and the English ULB 2017; whether the 1950 text is free is not stated anywhere I could read. | Credit "Indian Revised Version (IRV) Hindi, (c) 2017-2019 Bridge Connectivity Solutions Pvt. Ltd., CC BY-SA 4.0. Available at ebible.org/find/details.php?id=hin2017" now comes first in the catalog attribution, then the conversion note. Copyright, SPDX and licence URL columns unchanged. |
| OHCV | https://ebible.org/Scriptures/hincv_usfm.zip (`copr.htm`) | CC BY-SA 4.0 | (c) 1978, 2009, 2016, 2019 Biblica, Inc. | Biblica's required line "The original work by Biblica, Inc. is available for free at www.biblica.com and open.bible" was in the module's `metadata.attribution` but not in the catalog entry (hidden behind the converter note). The trademark (R) sign is already absent from the text (enforced by `forbid_text`). | Catalog attribution now starts with Biblica's line; the module keeps `trademark_removed` and the "does not necessarily endorse" notice. |
| TW-HI | https://git.door43.org/translationCore-Create-BCS/hi_tw (v8) `manifest.yaml`, `LICENSE.md` | CC BY-SA 4.0 | Hindi: BCS (creator and publisher). English original: unfoldingWord (English licence page: "(c) 2026 by unfoldingWord", CC BY-SA 4.0) | `copyright` column empty; attribution said "based on unfoldingWord translationWords" (correct only for this module); did not credit the original work as the LICENSE asks. | "a translation of unfoldingWord translationWords (English version 23), (c) unfoldingWord, CC BY-SA 4.0. Original work available at https://door43.org/." `copyright`: "Translation by BCS. Original work (c) unfoldingWord. CC BY-SA 4.0." |
| TN-HI | `hi_tn` v9 | CC BY-SA 4.0 | BCS; English original unfoldingWord | **Wrong work named**: the attribution said "based on unfoldingWord translationWords". No copyright. | "a translation of unfoldingWord translationNotes (English version 32)", same credit lines. Level 1 (not independently checked) is noted in the dossier. |
| TQ-HI | `hi_tq` v8 | CC BY-SA 4.0 | BCS; English original unfoldingWord | **Wrong work named** ("translationWords"); the title in the credit carried upstream's misspelling "प्रशन". | "a translation of unfoldingWord translationQuestions (English version 17)"; title corrected to "अनुवाद के प्रश्न". |
| OBS-HI | `Door43-Catalog/hi_obs` v8.3 (`LICENSE.md`: "a translation of unfoldingWord(R) Open Bible Stories ... original work by unfoldingWord is available from https://openbiblestories.org") | CC BY-SA 4.0 | Door43 World Missions Community / BCS; English original unfoldingWord; artwork (c) Sweet Publishing (images are not imported) | **Wrong work named** ("translationWords"). The text of the front and back sections still carried the "unfoldingWord(R)" trademark sign 8 times; unfoldingWord's licence says a translation must remove it. | Credit names Open Bible Stories and the openbiblestories.org line; the sign is removed (recorded in `modifications`). |
| IRV-NOTES-HI | same zip as IRV-HI | CC BY-SA 4.0 | (c) BCS | none | unchanged |
| OBSTN-HI, OBSTQ-HI | `Door43-Catalog/hi_obs-tn` v11.2, `hi_obs-tq` v8.2 (`manifest.yaml`: rights CC BY-SA 4.0, publisher BCS, creator Door43 World Missions Community, checking level 3) | CC BY-SA 4.0 | Door43 World Missions Community / BCS; English original unfoldingWord | new | credits as above for Open Bible Stories notes and questions, with English version numbers 11 and 8 |
| IRV-HI-ALN | `Door43-Catalog/hi_irv` v12 | CC BY-SA 4.0 (manifest `rights`) | creator Door43 World Missions Community, publisher BCS | new; the importer's default `copyright` text ("Word alignment and Strong's: (c) BCS") was replaced by what the manifest states | credit as in the manifest, plus a notice that the manifest lists "Holy Bible in Hindi: 1950" and the English ULB 2017 as sources, with no licence for the 1950 text |

**ULB and IEV: rejection stands.** The manifests of `hi_ulb` v5 and `hi_iev` v6 list the same source "Holy Bible in Hindi: 1950" and claim CC BY-SA 4.0 for the BCS/Door43 work. There is no statement of who holds rights in the 1950 base text or on what terms. The same entry appears in the manifest of `hi_irv` v12, which is the Door43 edition of the IRV. So the open question is the same for the IRV that is the default Bible: eBible's page names BCS as the copyright holder and publishes it as CC BY-SA 4.0, and nothing found contradicts that, but the question "is the 1950 Hindi text it revises free?" is not answered in any source I could read. The task spec says the Old Version (1955/1959) is under copyright. **TODO (human):** decide whether to ask BCS (the rights holder and licensor) for a statement of the IRV's base text, before publishing. Until then the catalog says only what BCS says.

The English licence pages read: unfoldingWord translationNotes (`en_tn` LICENSE.md): "(c) 2026 by unfoldingWord", CC BY-SA 4.0, and "unfoldingWord(R) is a registered trademark of unfoldingWord ... If you modify a copy or translate this work ... you must remove the unfoldingWord(R) trademark". The Hindi tW, tN and tQ text contains no such sign (the sources were searched); only the OBS front and back matter did, now removed.

Code: `door43lib/identity.py` (`default_attribution`, `default_copyright`, `UPSTREAM`; before round 3 every Door43 module without a LICENSE copyright line said "translationWords"; **the same fault is in the published wave 1 modules built without a copyright line (es, pt, ru and others): their attribution text names translationWords whatever the resource is. A rebuild would correct it; not done here**), `door43lib/obs.py` (trademark sign), `scripts/languages/build-catalogs.js` (`attributionOf`).

## Aligned IRV (Strong's numbers): effort

An aligned Hindi source exists: Door43 `hi_irv` v12 (word-aligned USFM 3, Strong's on 66.3% of words). The wave 1 importer reads it as is, so this was about an hour: one config entry (`bible_irv_hi_aln`), `build.js` skipping the reference linker for a Bible and stamping `content_sha256` (the importer leaves it empty; new `scripts/languages/restamp-digest.js --in-place`). Result: validate-module PASS, verify-module WARN only (spot checks, and a Strong's-lexicon check where 19% of the 342,002 rows resolve in the published English lexicons, which have gaps; 7 rows of G4458 are unresolved and specific to this module), round trip PASS, 31,102 of 31,102 verses. Costs: a second, different edition of the IRV (2021; 34.8% of its verses differ from IRV-HI), 68 MB installed (18.2 MB gzip, as large as the KJV with Strong's), and the provenance question above. It stays optional (not recommended, not in the starter pack). Aligning the eBible IRV 2019 text instead would need a verse-text matcher for the 65% of verses that match exactly and would leave 35% unaligned; not attempted.

## English modules with the old digest order (round 3)

Rebuilt locally (not published): `dictionary_amtract` (1.1), `dictionary_easton` (2.0.1), `dictionary_strongsgreek` (2.0.1), `dictionary_strongshebrew` (1.2.1) in `output/BibleModules/`: same uuid, same version, same content, only `content_sha256` re-stamped with the app's own `computeContentSha256` (`scripts/languages/restamp-digest.js`), each passing `validate-module.js`.

Does the old order break anything in the released app? Read in the Bible checkout (6760d83, branch feature/languages-hi; the release tags v1.0.0 to v1.0.1-beta.1 have the same `contentDigest.ts`): **no.** The app never recomputes `content_sha256` at install, update or verification. Install runs `validateModuleFileForInstall` (structure, uuid, format, canon, versification; no digest). Update and download verification compare the whole file's sha256 against the catalog `checksum` (`InstallationService`). The only readers of `content_sha256` are the keyword-index sidecar (its file name and freshness key is `<uuid>.<first 12 hex of content_sha256>`, any stable value works) and `apps/desktop/scripts/validate-module.js`, the authoring/CI check, which reports `content_sha256_mismatch` as an error: the 52 published modules would fail that check if someone re-ran it on them. So: no user-visible effect; fix them when each is next rebuilt for another reason. One side effect to know: a re-stamp changes the digest, so a user's existing keyword index for that module would be rebuilt after an update.

## What else belongs in a first Hindi release

- Core (already the starter pack): IRV-HI + TW-HI (the Hindi word list is the closest thing to a dictionary).
- Recommended in the catalog beside it: **IRV-NOTES-HI** (the IRV's own introductions and footnotes; same rights holder and licence as the Bible, so no extra provenance risk), **OBS-HI** (50 stories, level 3 checked), **TQ-HI** (comprehension questions, level 3).
- Available, flagged: **TN-HI** (checking level 1, 34 books; no Hindi reader has reviewed it), **OBSTN-HI** and **OBSTQ-HI** (level 3, but of interest mainly to translators), **OHCV** (second Bible, modern wording, non-traditional names).
- Hold: **IRV-HI-ALN** (second edition, 68 MB, source note).
- The Commentary Synthesis translation (task 0260) is a separate module.
- Nothing else free was found: no Hindi Strong's lexicon, no public-domain commentary or dictionary, no Hindi Bible in a public domain edition anyone can use (see the survey).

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

## Round 4: wave 1 credit fix

The importer credit fault (every Door43 module without a LICENSE.md copyright line said "based on unfoldingWord translationWords"; no `copyright`; OBS text kept the unfoldingWord(R) sign) was corrected in the wave 1 modules too (es, pt, ru, zh-Hans). Wave 1 is not on the public host (the published catalogs are English only), so the rebuilt modules exist only in `output/BibleModules/<lang>/`. Same uuid, `content_version` raised one patch level (`columns.content_version` in `wave1.json`, now allowed by `apply-module-overrides.py`); the KJV pin in `wave1.json` was updated to the current published file. es tw, tn, tq already had a correct LICENSE copyright line and are unchanged.
