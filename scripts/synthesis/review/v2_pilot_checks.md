# Opus checks of the prompt-v2 pilot re-run (20 entries per language, one prompt per check)

All five verdicts: **minor issues**. Entries with a real meaning error: hi 3 (12152 "transcendent" -> "most holy", 12231, 18194), es 1 (12178), pt-BR 0, zh-Hans 0, ru 2 (12187, 30356). First-review fixes held: every `###` heading is an exact quote of the default Bible verse (validator-enforced: 0 failures in 880 entries, 0 retries), no pronoun/gender changes in quotations, Latin-letter transliterations kept, Targum/LXX translated.

Open points for the full run (not yet in the glossaries):
- Headings that take words from the neighbouring phrase when the verse order forces overlap (zh 12187/18202/12178/12222, es 12231, pt 12231). Accept or trim to the shortest span.
- Bullets that cite a heading's words differ from the heading in a few entries (hi 27590, pt 27590, ru 27590/18229, zh 30356).
- KJV English left in prose in es ("el KJV" vs "la KJV"): use the "Spanish word + gloss" pattern, one form "la KJV".
- hi: Christ/Jesus honorific plural vs the glossary's singular; "व्यवस्था" for provision/order (reserved for the Law); लिये vs लिए in prose; Latin "Protevangelium".
- ru: prepositions before book names (fixed in the build: abbreviated names, Пс. 22:1); «ёлочки» added to quotes.
- Build fixes done after the checks: ru book abbreviations; hi "(A, via B)" -> "(A, B के द्वारा)"; hi Chrysostom spelling.

## Hindi Genesis 4-10 check (round 3, 20 entries): minor issues, 0 meaning errors
Fixed by re-running 9 flagged entries with the Opus notes as validator-style hints (12232, 12241, 12250, 12297, 12306, 12381, 12390, 12400, 12409): प्रभु परमेश्वर -> यहोवा परमेश्वर, व्यवस्था for non-Law uses, Latin Elohim, one spelling per name. Build decision: all personal names in attribution tokens stay Latin in Hindi (names table empty), commentary abbreviations unchanged.

## Round 4 (2026-12-09)
Haiku test, Hindi Genesis 11-20 (247 entries, prompt v2, same job-file setup as Sonnet round 3): 208 of 247 passed the validator first time (15.8% failed: 22 heading-not-in-verse, 11 line count, 8 entries dropped, 1 structure), 36 more on the first re-run, 3 on the second; all 247 passed in the end. Opus check (26 entries): verdict needs rework, 9 of 26 entries with a real meaning error (wrong referent, reversed gloss, wrong term), 15 minor, 2 clean; on 5 entries translated by both models Sonnet had no meaning error and followed the glossary better. Not added to the Hindi module (ledger kept in the work dir). Recommendation: Sonnet only.
Glossary round-4 notes (singular for Christ/God, shortest-span headings, the Law term only for the Law, exact heading words in prose, Latin terms and abbreviations, one spelling per name) added to es, pt-BR, zh-Hans, ru; 48 affected pilot entries re-run on Sonnet (es 12, pt-BR 7, zh-Hans 21, ru 8), the four pilot modules rebuilt and validated.
