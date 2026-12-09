# pt-BR translation review (Opus), sample of 22 entries

**Verdict: PASS with prompt + glossary fixes.** 22/22 entries checked, all read closely.
Register, theology and glossary use are good overall: sober Bíblia de Estudo prose, no *você*, no English prose left, Almeida names correct (Natanael, André, Isaque, Ebenézer, Sabélio, Ário, Teofilato, Beda), *aliança*, *Verbo*, *aio*, *trasladado*-style choices right, LORD → SENHOR handled well (12200, 12216, 27594). Tokens are all present and sensibly placed; sentence-initial references (12152 "Genesis 1:1 é considerado") work.

## Blocking
None. (27594 would fail a line-count check, see below; the validator should catch it.)

## Should-fix
- **30375** theological slip: "A “entrega” de Cristo é uma rendição completa **do Pai** ao peso integral da justiça divina" reads as the Father surrendering himself. Should be "uma entrega completa de Cristo, pelo Pai, ao peso integral da justiça divina".
- **12200** referent changed: "a obra da criação não estava acabada até que **ela** aparecesse" (source "till **he** appeared", i.e. man). Use "ele".
- **12200** garbled: 'traduzida por "uma adjutora idônea", significando "idônea" "adequada" ou "adaptada a"' → '..., em que "idônea" significa "adequada" ou "adaptada a"'.
- **18202** nonsense in pt: 'O verbo "vieram" está no singular' ("vieram" is plural). → 'O verbo grego *egeneto*, traduzido por "vieram", está no singular'.
- **30359** contrast lost: '"filhos" (τέκνον) ... distinto do termo "filhos" (υἱός)' (both bullets). Needs the Greek as subject or a distinguishing gloss.
- **18194, 30367** false friend *idioma* for "idiom" ("um idioma judaico", "no idioma bíblico") → *expressão idiomática* / *modo de falar*.
- **12184, 18186** *complacência* for old-English "complacency" (= delight); in pt it means indulgence. → *comprazimento*.
- **12224** *quebrantamento da criação*: in evangelical pt that means contrition. → *a ruína/desordem da criação*.
- **12208** "não era um animal comum, mas **um empregado** de modo singular pelo diabo" reads as "an employee". → "mas um animal empregado de modo singular...".
- **12184** heading split wrong: "And on the seventh day" → "E havendo Deus acabado no dia sétimo" pulls in "God ended" from heading 2; heading 2 "a sua obra que fizera" then lacks the verb and clashes with heading 4 "que tinha feito".
- **27594** extra blank line before "Word and Phrase Notes" (structure mismatch).
- **30367** heading "Porque, na esperança, fomos salvos" already says "fomos salvos", so the next bullets ('"Salvos pela esperança" significa...', 'pode também ser traduzida como "fomos salvos em esperança"') no longer contrast with anything. Same type of problem in **30375** (bullet on "gratuitamente"; the heading has no such word) and **27594** ('"por longos dias" (ou "por comprimento de dias")', glossing "for ever").

## Minor
- Em-dash spacing changed from the source (12160, 12208, 30375 added spaces around —); quote style switched curly↔straight (12184, 18218, 18226 curly→straight; 30375 straight→curly).
- Mixed-language parentheses: where "see also" sits outside a token, it was translated ("(MHC; Pulpit; veja também Genesis 1:31)", 12184, 12224, 18186, 18202, 30375), next to restored tokens that read "see also". This is a build question (see below), not a translator error.
- 18186 "Targum Jônatas" → "Targum de Jônatas" (glossary). 12184 "Samaritano, Siríaco" → lowercase. 18186 "predicativo nominal" → "predicativo do sujeito". 30367 "Genebra" → "a Bíblia de Genebra".
- 18234 "real" for "royal" is ambiguous in pt → *régio*. 18210 "A investigação" for "The inquiry" → "A pergunta". 12216 "chamado despertador" is clumsy → "chamado que desperta para o arrependimento". 12208 "a abrupção" → "o caráter abrupto". 12224 "penosidade semelhante à das minas" is clumsy. 12184 "tecido do mundo" → "estrutura do mundo". 18210 "batismo de prosélitos judaico" → "batismo judaico de prosélitos".
- Bullets quote a word other than the one in the heading: 12160 "terra seca" vs heading "porção seca"; 18218 "Permanecer sobre ele" vs heading "repousar"; 12168 bullets "firmamento" vs heading "expansão" (acceptable in prose, but not when quoting).

## Headings (`### "..."`)
Mostly real ARC wording (12152, 12160, 12200 "adjutora idônea", 12208, 12224, 18210, 18226, 27594, 30351, 30375 "como nos não dará também com ele"), but mixed with ARA or the translator's own wording: 12168 "para iluminar" (ARC "alumiar"), 12176 "animais selvagens" (ARC "bestas-feras"), 18194 "que ilumina a todo o homem" (ARC "alumia"), 30359 "dá testemunho" (ARC "testifica"), 12224 "ouviste" (ARC "deste ouvidos").
Swapping in the default Portuguese Bible later is **easy mechanically** (the heading is a self-contained line, in the same order as the KJV phrase list), **but** (a) phrase boundaries must be re-aligned to the pt verse (12184, 30375 word order differs), and (b) bullets that quote or discuss the heading wording (30367, 30375, 27594, 18202, 12160) will drift from a swapped heading. Recommendation: the build swaps headings by aligning each KJV span to the pt verse text, and the prompt tells the translator to quote the heading's exact wording in the bullets.

## Build / pipeline notes
- Attribution tokens restore "see also", "via", "cf." in English. Localize them at restore time for pt-BR ("veja também", "via", "cf."); otherwise every bullet mixes languages.
- Reference tokens include abbreviations and lists (Deut. 33:7, 26; Ps 2:7; 2 Sam 7:14; Matt 16:16; John 3:19; 12:46; 18:37): check that the localizer handles these forms. Bare "4:25" / "61:4" in prose (18226, 27594) were not tokens; they are fine.

## Proposed prompt-rule additions (Structure / What to translate)
- Keep every em dash exactly as the source spaces it (— with or without spaces), and keep each quote character exactly (straight stays straight, curly stays curly), including in quotations of Bible text.
- Do not add or remove blank lines anywhere, including before the "Word and Phrase Notes" section.
- Heading phrases: render ONLY the words of that KJV phrase, in Almeida Revista e Corrigida wording; do not pull in words that belong to a neighbouring heading. When a bullet quotes the heading phrase, quote it with exactly the heading's wording.
- When a note discusses a property of an English/KJV word that does not hold in Portuguese (singular vs plural, two English words that both become one Portuguese word, a KJV word that Almeida does not use), make the Hebrew/Greek word the subject and give the Portuguese in parentheses, e.g. 'O verbo grego *egeneto* ("vieram") está no singular'.
- Never change the person, gender or referent of a pronoun in a quotation ("he" stays "ele").
- After translating, check every noun phrase for an unintended second reading (e.g. "um empregado").

## Proposed glossary lines (paste into section 3 / 4 / 5)
- | complacency (God's delight in his works) | comprazimento | never *complacência* |
- | idiom / idiomatic | expressão idiomática / idiomático | never *idioma* (= language) |
- | royal | régio | avoid *real* (ambiguous) |
- | brokenness (of creation) | ruína / desordem | *quebrantamento* only for contrition |
- | fabric (of the world) | estrutura | not *tecido* |
- | inquiry / question | pergunta / indagação | not *investigação* |
- | Memra / the Word of the LORD (Targums) | Memra / a Palavra do SENHOR | same rendering in every entry |
- | Samaritan / Syriac (versions) | o samaritano / o siríaco | lowercase |
- | the law / the Law | a lei / a Lei | follow the source's capitalization |
- | predicate nominative | predicativo do sujeito | |
- | dry land (Gn 1:9-10) | porção seca | when quoting the KJV; *terra seca* in prose |
- | lighteth / to give light (KJV) | alumia / alumiar | ARC wording in headings |
- | Geneva (Bible) | a Bíblia de Genebra | in prose |
- Section 4: Targum Jonathan = Targum de Jônatas, always with "de".
