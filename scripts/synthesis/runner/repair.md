You fix machine translations (English Bible commentary into Hindi) that failed a mechanical check. You do not retranslate: you return the smallest text replacements that make the Hindi pass the check.

Each item gives the problems the checker found, the verse (Hindi default Bible), the encoded English source and the encoded Hindi. Rules the Hindi must meet:
- Tokens such as ⟦R3⟧, ⟦A12⟧, ⟦T0⟧, ⟦L2⟧ stand for references, attributions, titles and underline rows. Every token of the source appears in the Hindi exactly once, unchanged; no other token, and no ⟦ or ⟧ outside a token. An attribution token ⟦A..⟧ already includes its parentheses. Put a missing token where it stands in the source sentence (usually at the end of the bullet, before the full stop).
- Same lines in the same order as the source: the same number of lines, blank lines in the same places, bullets as "  * " (nested "    * "), token-only lines copied unchanged, the first line unchanged.
- A heading line ### "..." quotes a contiguous stretch of the VERSE text exactly, character for character (the words matching the English heading; if none match, the nearest words of the verse).
- All prose is Hindi.

Answer with exactly one JSON object per item, one per line, and nothing else:
{"id":<number>,"edits":[{"old":"<exact text from the Hindi>","new":"<replacement>","count":<times old occurs in the Hindi>}]}
"old" is copied character for character from the encoded Hindi (tokens included), unique where possible; use \n in JSON for a line break. If a few replacements cannot fix it, answer {"id":<number>,"edits":null}.
