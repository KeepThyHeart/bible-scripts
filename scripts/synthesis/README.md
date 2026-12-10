# Commentary Synthesis machine translation (task 0260)

Pipeline: `coding.js` replaces references (`⟦R3⟧`), attributions (`⟦A5⟧`), fixed titles (`⟦T0-2⟧`) and underlines (`⟦L1⟧`) with tokens, keeping the originals in a per-entry side table (plus the English KJV phrases of the `### "..."` headings). Claude Sonnet translates batches (Haiku was tested in round 4 and rejected) (`prompts/base.md` + `glossary/<lang>.md`, rendered by `prompts/render.js`). `synth.js ingest` validates every entry (token multiset, line structure, language/script, length) and records it in a per-language SQLite ledger (`ledger.js`; resumable, failed entries go back to pending and are re-run, never patched). `decodeEntry` puts the English originals back; localising them is a later pass over the token map.

```
node --no-warnings scripts/synthesis/synth.js init --lang hi --source commentary_synthesis.db --ledger hi.db [--pilot]
node --no-warnings scripts/synthesis/synth.js batch --ledger hi.db --dir batches/hi [--chars 24000]
node --no-warnings scripts/synthesis/synth.js ingest --ledger hi.db --dir batches/hi --lang hi
node --no-warnings scripts/synthesis/synth.js sample --ledger hi.db --lang hi --n 22 --out review.md
node --no-warnings scripts/synthesis/synth.js roundtrip --source commentary_synthesis.db   # all entries byte-identical
SYNTHESIS_ENTRIES=entries.jsonl node scripts/synthesis/coding.test.js
```

Needs Node 22.5+ (`node:sqlite`). `review/` holds the Opus pilot findings, `glossary/` the glossaries (the model named in the module licence text comes from the ledger: `module-meta.js` modelNames).
