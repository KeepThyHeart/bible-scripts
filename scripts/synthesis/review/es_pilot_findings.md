# Spanish (es) review: findings

**Verdict: pass with prompt + glossary fixes.** Entries checked: 22 of 22 (all read closely; 12168, 18218, 27594 a bit faster).
The Spanish is fluent, reverent and faithful. Structure, bullets, token placement and spacing are clean everywhere. Sentence-final periods come after trailing tokens, and no English prose is left outside tokens. Theological terms follow the glossary (pacto, justicia, el Verbo, Jehová Dios, ayo, sábado, escogidos). The real problems are: KJV-vs-RV wording mismatches that the notes then discuss; a few meaning slips; and some build-side token localization.

## Blocking (build/pipeline, not the translator; confirm before publishing)
- Restored attribution tokens keep English inside: "see also", "via", "Theophylact", "Chrysostom", "Calvin", "Luther", "Geneva". The translator's own prose correctly writes Calvino/Lutero/Teofilacto/Crisóstomo and "véase también", so a page mixes both. Examples: 12192 "Calvino subraya ... (Calvin)"; 12184 "(MHC; Pulpit; véase también Genesis 1:31)" next to "(Gill; see also MHC)" lines; also 12224, 18186, 30375 "(Barnes; véase también Acts 2:23, Poole)". The build must localize the connective words in A-tokens (see also → véase también, via → en/según, cf. stays), and decide whether to localize commentator names in them.
- Reference tokens show English book names (Genesis, John, Psalm, Ps, Deut., 2 Sam, Matt, Malachi, Zechariah). The build must map them to RV names/abbreviations. Check whether "Deut. 33:7, 26; Ps. 33:20" (12200), "Ps 2:7; 2 Sam 7:14" (18234) and "Matt 16:16" were tokenized. If they were not, the translator left English abbreviations in prose.

## Should-fix (meaning / heading-note consistency)
- **30351** heading "los que viven según la carne" (RV1960) collapses the distinction the notes draw ("en la carne" vs "conforme a la carne" Rom 8:4). Use RV1909/KJV "los que están en la carne".
- **30359** "children" vs "sons": both become "hijos" ('"hijos" (τέκνον) ... se distingue del término "hijos" (υἱός)'), so the point is lost. Also, heading "a nuestro espíritu" vs note "lo cual indica un testimonio conjunto": the Spanish says "to", but the note argues "with". Add a gloss (gr. συμμαρτυρεῖ, "juntamente con").
- **30367** KJV "saved by hope" became heading "en esperanza fuimos salvos". Bullet 4 then says it "puede traducirse también como 'fuimos salvos en esperanza'", which is the same thing. The contrast is lost.
- **12200** EXB quote "till he appeared" (he = man) is rendered "hasta que **ella** apareció". That changes the referent; use "él".
- **12192** heading "brazos", but its note says 'El término "cabezas" se traduce...'. Write '"brazos" (lit. "cabezas", ראשׁים)'. Same entry: "anterior al diluvio ... alterada por el Diluvio" (redundant, inconsistent capital; glossary says lowercase). Also "debajo de Babilonia" should be "aguas abajo de Babilonia".
- **12176** heading "y animales domésticos según su género" is neither RV1909 nor RV1960 ("y ganado según su género"), and the next bullet says "ganado". The creeping-things heading uses "según su género" where RV has "según su especie".
- **12216 / 18186** Memra rendered three ways: "Palabra de Jehová Dios", "*Memra* (Palabra del Señor)", "el Verbo del Señor". Pick one (see glossary below).
- **30367** "Ginebra y Gill" for "Geneva" (the Geneva Bible notes). "Ginebra" alone reads as the city; use "las notas de la Biblia de Ginebra".
- **27594** heading "por largos días", but the note opens 'La expresión "para siempre" (o "por largos días")': the note quotes a phrase the reader never sees. **30375**: the note discusses "gratuitamente", which the RV heading lacks. Same root cause as 30367.

## Minor
- Questions split across headings lose their marks: 12208 '### "¿Conque Dios os ha dicho"' / '### "No comáis de todo árbol del huerto?"'; 18210 '### "¿Por qué, pues, bautizas"'. Each heading should be balanced: ¿…?
- Curly quotes in the source were turned straight (glossary 6 violation): 12184 "muy bueno", "cesar"; 18226 "sin medida", "hallar"; 30375 "todo está incluido...".
- Heading wording mixes RV1909 and RV1960 within one verse: 12184 "Y en el séptimo día" (RV: "en el día séptimo"), "de toda la obra que hizo" (RV: "de toda su obra que había hecho"); 18194 "Aquella era" vs RV1909 "Aquel era", and "que venía" vs "que viene"; 18218 "pero" vs RV "mas"; 30367 "pues" vs RV "porque".
- Calques and awkward wording: 12184 "con Dios cesando de crear"; 12152 "ser herido de temor reverente" (better "sobrecogerse de temor"); 12216 "llamado despertador" (sounds like an alarm clock); 12200 "socio igual" (business register; better "compañera igual"); 30375 "no negó a su Hijo al sufrimiento" (better "no eximió a su Hijo del sufrimiento"); 12192 'el "un solo río"'.
- Inconsistent capitalization: "Divinidad" vs "deidad" (18186); "la ley" lowercase throughout 18202 vs "la Ley" in 12216 (glossary says capitalize the Mosaic Law); "Luz verdadera"/"luz verdadera" (18194).
- 12168 heading "expansión" vs prose "firmamento" is acceptable (RV vs prose), but should be a stated rule. 12208 heading "animales del campo" vs bullet "las bestias del campo".
- 18226 "compartirle la noticia" (regional; better "darle la noticia").

## Headings and a later swap to the default Spanish Bible
The headings are separate `### "..."` lines, so swapping them is mechanical. **The echoes are not.** Many bullets quote the heading wording ("según su género", "por amor de ti", "expansión de los cielos", "fue hecha", "me seguirán", "Hemos hallado"), so a heading swap leaves the bullets quoting the old wording. Today's mix of RV1909, RV1960 and ad-hoc wording makes this worse. Fix it at the source: give the translator the verse text of the chosen edition and require verbatim quotes.

## Proposed prompt-rule edits
- Headings: "The input gives the verse in <default Spanish Bible>. Copy the heading phrase verbatim from that text, the shortest span that corresponds to the KJV phrase. Quote the same words inside bullets. Do not mix Reina-Valera editions."
- "When a note discusses a word or reading that the Spanish verse does not contain (KJV 'by hope', 'for ever', 'freely', 'with our spirit', 'heads'), quote the Spanish word and add the literal sense in parentheses: '"brazos" (lit. "cabezas")', '"a nuestro espíritu" (gr. "juntamente con")'. Never let the note contradict the heading."
- "A split question keeps balanced marks in each heading: ¿…? in both."
- "When English distinguishes two words that Spanish renders the same (children/sons, beast/cattle), keep the distinction with the original-language word or a gloss."
- "Keep pronoun referents and gender exactly as the source (he ≠ ella)."

## Glossary additions (paste-ready)
- | Memra / Word of the LORD (Targum) | la Palabra (*Memra*) de Jehová | One rendering everywhere; "el Verbo" only for John's Logos. |
- | firmament | el firmamento | Inside RV quotes and headings: "expansión". |
- | cattle / beast (of the earth) / creeping thing | ganado / animales (bestias) de la tierra / animal que se arrastra | As RV Gen 1:24-25. |
- | Geneva (notes) | las notas de la Biblia de Ginebra | Never "Ginebra" alone. |
- | Flood / Deluge / pre-Flood | el diluvio / antediluviano | Always lowercase. |
- | Divinity / deity / Godhead | divinidad / deidad / la Deidad | Lowercase except "la Deidad" for the Godhead. |
- | complacency (old sense) | complacencia, deleite | |
- | below (a city, of a river) | aguas abajo de | |
- | that prophet | el profeta | Matches RV Jn 1:21, 25. Replaces "aquel profeta" (the table and the pitfall example contradict each other). |
- Section 6: "Curly quotes in the source stay curly in the translation; do not straighten them."
- Section 7: "Use 'la Ley' (capital L) for the Mosaic Law in prose, also in John 1:17 notes; keep RV's lowercase only inside quotes."
