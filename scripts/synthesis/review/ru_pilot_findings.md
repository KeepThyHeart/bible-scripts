# Russian (ru) review: Opus findings

**Verdict: PASS WITH PROMPT + GLOSSARY FIXES.** Entries checked: 22 of 22 (all read closely; the 4 Gen 1 entries more quickly).
The Russian is fluent, reverent and theologically literate. Synodal names are right, and so are Synodal quotes (Gal 3:24 детоводитель, Lk 3:22, Jn 3:34 не мерою, Gen 22:12). Structure and line counts are intact, and no English prose is left. Most `###` headings already use Synodal wording. Four meaning errors need hand fixes. The rest is consistency work that the rules below should prevent.

## Blocking (meaning or theology wrong; fix these entries by hand)
- **12216**: "pre-incarnate appearance of Christ" became "о **ранее воплотившемся** явлении Христа" ("an appearance of Christ who had already become incarnate"), which inverts the doctrine. Use "о явлении Христа **до воплощения**".
- **18202**: "The verb 'came' is singular" became "Глагол "произошли" стоит в единственном числе". That is false in Russian, because произошли is plural. Use "Глагол (греч. egeneto; в русском переводе "произошли") стоит в единственном числе".
- **12200**: The heading uses Synodal "сотворим ему помощника", but a bullet says "Употребление "Я сделаю" (а не "сотворим")", so the entry contradicts itself. The bullet must say that KJV and the Hebrew have "I will make" (singular) and Synodal has "сотворим". In the same entry, "till **he** appeared" became "пока не явилась **она**", which changes the referent.
- **18194**: "Christ is the archetype of light" became "Христос — **прообраз** света". In this glossary прообраз means a *type*, so the sentence now says the opposite. Use **первообраз**.

## Should-fix
- **Headings that overlap their neighbour**: 12184 ("И совершил Бог к седьмому дню" for "And on the seventh day"), 12208 ("Змей был хитрее" for "Now the serpent", followed by a separate heading "хитрее") and 30375 ("Тот, Который Своего собственного Сына не пощадил" for "He that spared not", followed by heading "Своего собственного Сына"). Each heading should cover only its own words.
- **Headings that are neither Synodal nor KJV**: 12184 "которые Он **производил**" (Synodal: делал); 27594 "будут сопровождать меня" (Synodal: да сопровождают); 30375 word order (Synodal: "как с Ним не дарует нам и всего?"); 12224 "послушался" (Synodal: послушал).
- **A heading and its bullets disagree on the key word**:
  - 27594: the heading is "многие дни" but the bullet glosses "навеки".
  - 30351: the heading is "живущие по плоти" but every bullet discusses "во плоти", and one bullet compares it with "по плоти" (Rom 8:4), which is circular.
  - 30375: a bullet glosses the word "даром", which does not appear in the heading.
  - 18194: the heading has "всякого человека" but the bullets say "каждым человеком".
  - 12192: the heading has "рая" (Synodal) but the bullets say "сад". That one is acceptable, but the bullets give "four heads" as both "главные реки" and "главы".
- **Names**: 12200 "Эвенезер" should be Synodal **Авен-Езер** (1 Sam 7:12). 18186 has mixed script inside a restored token: "Targum Онкелос", "Targum Ионафан". It should be "Таргум Онкелоса / Ионафана".
- **Serpent**: 12208 mixes змей (Synodal) with Slavonic "змия, змием". Use змей / змея throughout the prose.
- **Glossary drift**:
  - "евангелие" is lowercase in 18202 but capitalised in 18226.
  - Law of Moses is "закон" (lowercase) throughout 18202, against the glossary's "Закон". The Synodal Jn 1:17 quote is lowercase, so the glossary needs a rule.
  - Divine Persons: "Лиц в Божестве" in 12152, but "различие лиц" and "одно Лицо" in 18186.
- **Wrong word senses**:
  - 27594 "заветное благословение", "заветное" (in Russian: cherished or secret). Use "благословение завета" / "в смысле завета".
  - 12216 "милостивое **преследование**" (persecution). Use "милостивое взыскание (поиск)".
  - 12152 "случайность творения" for contingency. Use "зависимость (обусловленность) творения".
  - 12168 "в **даче** света земле". Use "в освещении земли".
- **Quotes that should be Synodal**: 30351 "плотский ум … враждой против Бога" should be Synodal Rom 8:7 "помышления плотские суть вражда против Бога".

## Minor
- 12152 "Книги Бытие" should be "Книги Бытия".
- 12224 "благословение Genesis 2:15" is missing a preposition ("из Быт 2:15").
- 12224 "(… см. также EXB о связанном с этим обсуждении …)" is ungrammatical.
- 12168 "Еврейское слово "поставил"" should be "Еврейское слово, переведенное "поставил"".
- 18234 "невдохновенное" should be "не боговдохновенное".
- 30367 "лексическое прозрение" should be "наблюдение".
- 30351 "одержимым ею" suggests demon possession; use "всецело во власти ее".
- 12176 "Опущение" should be "Отсутствие".
- Божий / Божья are mixed (Сыном Божиим vs детей Божьих). Pick one rule.
- **Transliterations are inconsistent.** Quoted ones are cyrillised (Элохим, Берешит, нахаш, арум, аф ки, Машиах, *Мемра*, *Логос*), while italic or parenthetical ones stay Latin (*bara*, miqveh, kenegdo, *logos endiathetos*). The source treats them all as transliterations. Choose one rule (below).

## Tokens and pipeline (not the translator's fault)
- Placement, spacing and the full stop after attributions are correct in all 22 entries. Refs sit naturally in the prose ("в John 1:1", "из Romans 8:7").
- **Some attributions were only partly tokenized**, so their "see also" / "cf." was translated. Examples: 12184 "(MHC; Pulpit; см. также Genesis 1:31)", 18202, 18186, 30375 "(Barnes; см. также Acts 2:23, Poole)". Fully tokenized ones keep English "see also" / "cf." (18234 "(Lange; cf. Gill, Ellicott)"). The build must localise "see also"/"cf."/"via" inside attribution tokens, or the mix will show.
- **Psalm references need Synodal (LXX) numbering when the build localises refs**: Ps 23→22, 33:7→32:7, 33:20→32:20, 45:7→44:8, 21:4→20:5, 61:4→60:5, 50:23→49:23, 90:2→89:2. 2 Sam / 1 Sam become 2 / 1 Цар.

## Swapping headings to the default Russian Bible
This would be easy. About 85% of the headings already are Synodal text. A swap would break only the entries whose bullets discuss a KJV word the Synodal lacks or renders differently:
- 12200 I will make
- 18202 came (singular)
- 27594 for ever
- 30351 in the flesh
- 30359 "with our spirit" (Synodal: духу нашему, i.e. "to our spirit")
- 30367 by hope
- 30375 own, freely

The bullets in these entries need a "в KJV — …; в Синодальном — …" clause whatever heading is chosen.

## Proposed edits (paste into the glossary)
- Heading rule: take the Synodal words that cover exactly this KJV phrase and no words from neighbouring headings. Quote the Synodal text verbatim (spelling, word order, чрез).
- If a bullet discusses a KJV word that the Synodal lacks or renders differently, keep the Synodal heading and write in the bullet: «в KJV — "I will make"; в Синодальном переводе — "сотворим"». Never claim a grammatical fact (number, tense) about the Russian word when the source states it about the English, Hebrew or Greek word.
- Every quoted phrase in the bullets must match its own heading word for word.
- | archetype | первообраз | not прообраз (= type) |
- | pre-incarnate | до воплощения / довоплощенный | never "ранее воплотившийся" |
- | covenantal | завета (genitive), относящийся к завету | never "заветный" |
- | contingency (of creatures) | зависимость, обусловленность | not "случайность" |
- | pursue (God's mercy) | следовать, гнаться | never "преследование" for God's own action |
- | Person (of the Trinity) | Лицо (Ипостась) | always capital |
- | serpent (Gen 3) | змей (gen. змея) | "змий" only in quoted Synodal (Rev 12:9) |
- | Ebenezer | Авен-Езер | Synodal 1 Sam 7:12 |
- | Targum Onkelos / Jonathan | Таргум Онкелоса / Ионафана | |
- | carnal mind | помышления плотские | Synodal Rom 8:7 |
- | Gospel / gospel | Евангелие | always capital, the message as well as the book |
- | the law (Jn 1:17, Rom) | закон | lowercase inside Synodal quotes and headings; "Закон" only when the source capitalises the Law of Moses as a corpus |
- | Божий / Божья | Божий in fixed titles (Сын Божий, Царство Божие, Агнец Божий); otherwise Божий/Божия/Божие consistently | |
- Transliterations: a word with an established Russian form (Элохим, Логос, Мессия, Машиах, Мемра, Таргум) goes into Cyrillic. Every other transliteration (*bara*, miqveh, kenegdo, *logos endiathetos*) stays exactly as in the source.
- A book name in prose is declined: "Книги Бытия", "в Книге Бытия".
- When a reference stands where a noun would, add the preposition Russian needs: "благословение из ⟦R2⟧", not "благословение ⟦R2⟧".
