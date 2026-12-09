# Hindi (hi) review — Opus, 2026-12-09

**Verdict: PASS with prompt + glossary fixes** (plus one build fix). Entries checked: 22 of 22 (all read closely). Structure: every entry has the same bullet and heading counts as the English. No Devanagari digits, no space before ।, every bullet ends in । ? or !. Register is good: reverent IRV-style Hindi, glossary core terms (परमेश्वर, यहोवा, अनुग्रह, मन फिराव, पवित्र आत्मा masculine, कलीसिया, याजक, स्वर्गदूत) are right, with no Hindu- or Urdu-loaded slips. Names are right (हव्वा, हिद्देकेल, फरात, नतनएल, अन्द्रियास, शमौन, एलिय्याह). Headings already follow IRV wording closely.

## Blocking (build, not translator)
- Restored attribution tokens leave English inside Hindi sentences: "see also" (222 times) and "cf." (entry 17: "(Lange; cf. Gill, Ellicott)", "(TFG; cf. Gill)"). The translator wrote यह भी देखें / तुलना करें only where those words were outside tokens (entries 5, 11, 13, 20, 22). So the same entry mixes "(Gill; see also MHC)" with "(Barnes; यह भी देखें Acts 2:23, Poole)". The build must localise "see also" → यह भी देखें, "cf." → तुलना करें, and "via" → के द्वारा inside attribution tokens. Book names in reference tokens (Genesis 1:1, Ps 2:7, Deut. 33:7) also stay English. Decide whether the build maps them to Hindi book names (उत्पत्ति 1:1).

## Should-fix (meaning / theology)
- E13 (John 1:17) and E9: "dispensation" is rendered व्यवस्था, the glossary word for the Law. In E13 "the New Dispensation, in contrast to the Old Dispensation represented by the law" reads "नई व्यवस्था … पुरानी व्यवस्था … व्यवस्था द्वारा दर्शाई गई", which makes grace a "new Law". E13 b2 "उन व्यवस्थाओं" and E9 "छुटकारे की व्यवस्था" have the same problem.
- E17 "since the taking of Jerusalem … must have entirely laid aside" → "यरूशलेम के लिए जाने के बाद से … छोड़ देना चाहिए था". "Taking" (the fall of the city) became "going to", and an inference became an obligation.
- E10 "Adam … not to be excused" → "वह क्षमा के योग्य नहीं" ("not worthy of forgiveness"): this is a theological shift. Use "फिर भी उसका कोई बहाना नहीं" or "वह निर्दोष नहीं ठहरता".
- E7 EXB quote "till he appeared" (he = man) → "जब तक वह प्रकट न हुई" (feminine, i.e. the woman).
- E3 "firmament" → अन्तरिक्ष ("outer space"). This is anachronistic and clashes with "solid dome". IRV Gen 1 uses अन्तर.
- E8 "Now the serpent" → heading "अब सर्प" (temporal "now"). KJV "Now" is a discourse marker; drop it ("सर्प …"). E8 also mixes साँप (overall notes) and सर्प (phrase notes), and "satyr" → वन-देवता ("forest deity"), which is loaded wording; use "बनमानुष-जैसा प्राणी".
- E6 बाटिका (10×) is a misspelling; IRV has वाटिका, which E8 uses.
- Curse: श्राप/श्रापित in E8 and E10 (10×), but शाप in E22. IRV uses शाप/शापित (Gen 3:17 "भूमि तेरे कारण शापित है"). Fix the E10 heading too.
- E16 "Messias": the translator coined मसीहा to separate it from मसीह. Verify the IRV for John 1:41 and 4:25 (OV/IRV read "ख्रिस्त, अर्थात् मसीह" there, I believe) and fix one rendering for both. E16 b-last also says "मसीह … इब्रानी "मसीहा" का यूनानी अनुवाद", so the two words swap roles inside one entry.
- Transliterations are inconsistent: E1, E4, E11 and E13 keep Latin (Elohim, Bara, *asah*, *Logos*, egeneto), but E8, E9 and E10 convert to Devanagari (नाहाश, अरूम, एलोहीम, *इत्साबोन*, अफ़ की). The latter breaks prompt rule "transliterations stay as they are". Pick one rule (see edits).
- E11 "(Genesis 28:20, Targum ओंकेलोस)": "Targum" is left in English prose; it should be तर्गुम ओंकेलोस / तर्गुम योनातान.
- Commentators' honorifics are inconsistent: "कैल्विन … देते हैं" (E6, E7), "कैल्विन बल देता है" (E17), "लूथर तर्क देता है" (E12), "लूथर ज़ोर देते हैं" (E22).
- Heading and bullet wording differ when a bullet quotes the heading. E18 heading "भलाई और करुणा" vs bullets "भलाई और दया". E5 heading "जिसे वह करता था" vs b-last "जिसे उसने बनाया था". E17 heading "महाराजा" vs bullets "राजा". E19 heading "शारीरिक दशा में" vs bullets "शरीर में". E2 heading "वैसा ही हो गया" vs b5 "ऐसा ही हो गया". E22 "मुफ़्त में" quotes a word that is not in the heading; the IRV has सेंत-मेंत.

## Minor
- Divine: ईश्वरीय 24×, दैवी 17×, परमेश्वरीय 6×, दिव्य 4×. Adoption: गोद लिए जाना (E20) vs लेपालकपन (E20 b-late, the IRV word). Conscience: विवेक (E9, E20) vs अन्तःकरण (E12). Conversion: मन फिराव (E16) vs परिवर्तन (E21). Tempt: परखना (E8, E19) vs परीक्षा.
- Grammar/gender: E5 "की गई त्रुटिपूर्ण सुधार" → किया गया … सुधार; E9 "उसके पुनःप्राप्ति" → उसकी; E16 "सुसमाचार-लेखक का व्याख्या" → की; E6 "एक ऐसी भूगोल" → ऐसे भूगोल … बदल गया; E11 "सबेलियस की उस भूल … जिसने कहा" → जो कहता था (also the Arius bullet).
- Word choice: E19 "spiritual principle" → सिद्धान्त (doctrine); E4 uses तत्त्व, which is better. E19 "love with all their mind" → मन; IRV Mt 22:37 has बुद्धि. E18 "vow" → शपथ (should be मन्नत). E13 "beatitude" → परमानन्द (Hindu-philosophy ring; use परम आनन्द). E12 "mission" → मिशन, and E15 renders it उद्देश्य. E17 "conviction" → धारणा (should be दृढ़ विश्वास). E10 "स्पष्ट और सुस्पष्ट" is redundant.
- Spelling variants: लिए/लिये, प्रकट/प्रगट, दुख/दुःख. Pick the IRV forms.
- Heading swap to the default Hindi Bible (IRV) is easy. Headings are already IRV wording for E2, E5, E9, E10, E11, E13, E15, E18, E20, E21, E22 and nearly so elsewhere. Three caveats: E12 h3 already uses IRV "जगत में आनेवाली थी" (the Light comes), but the bullets discuss KJV "every man that cometh" (an idiom for birth). E18 IRV "साथ साथ बनी रहेंगी" hides the "pursue" sense the bullets explain. E7 "आदम" vs IRV "आदमी"? (verify). A swap must keep the bullets' quoted words in step with the headings.
- Source-side (not translation): E11 cites John 1:6 for "God" used of the Father; E3 cites Luke 23:43 for the "heaven of the stars". Pass to the English synthesis owner.

## Proposed edits

Prompt rules (add under "What to translate and how"):
- When a bullet quotes the phrase of its `###` heading, or part of it, use exactly the heading's Hindi wording.
- Latin-letter transliterations (Elohim, bara, nachash, *itsabon*, egeneto, Logos) stay in Latin letters exactly as in the source, italics kept. Hebrew and Greek script stays as is. Never convert to Devanagari.
- Commentators and Church Fathers in prose take honorific plural verbs consistently ("कैल्विन कहते हैं", "लूथर तर्क देते हैं"); biblical persons stay singular as in the IRV.
- English discourse markers in KJV headings ("Now", "And", "So then") follow the IRV; never render "Now" as अब.

Glossary lines (paste into §3, `| English | Hindi | note |`):
- | dispensation (Old/New) | (पुराना/नया) युग; प्रबन्ध | never व्यवस्था (= the Law) |
- | firmament | अन्तर | IRV Gen 1:6-8; never अन्तरिक्ष |
- | serpent | सर्प | IRV Gen 3; not साँप |
- | garden (Eden) | वाटिका | never बाटिका |
- | curse; cursed | शाप; शापित | never श्राप |
- | divine | ईश्वरीय | not दैवी/दिव्य/परमेश्वरीय |
- | adoption | लेपालकपन | IRV Rom 8:15 |
- | conscience | विवेक | IRV Rom 2:15; not अन्तःकरण |
- | conversion | मन परिवर्तन | distinct from repentance (मन फिराव) |
- | tempt; temptation | परीक्षा करना; परीक्षा | not परखना |
- | Messias (Jn 1:41; 4:25) | (IRV form — verify ख्रिस्त) | Messiah elsewhere = मसीह |
- | freely (gratis, dōrean) | सेंत-मेंत | IRV Rom 3:24; never मुफ़्त |
- | mind (intellect) | बुद्धि | Mt 22:37; "carnal mind" = शारीरिक मन |
- | vow | मन्नत | |
- | principle (inner life-principle) | तत्त्व | सिद्धान्त only for doctrine/rule |
- | Targum Onkelos / Jonathan | तर्गुम ओंकेलोस / तर्गुम योनातान | |
- | eternal (of God) | सनातन | eternal life stays अनन्त जीवन |
- Spelling: लिए (not लिये), प्रगट (IRV) or प्रकट (pick one), दुःख.

Build: localise "see also" → यह भी देखें, "cf." → तुलना करें and "via" → के द्वारा inside attribution tokens. Decide whether to map reference book names to Hindi.
