# zh-Hans review findings (Opus reviewer, prompt v1)

**Verdict: pass with prompt+glossary fixes.** 22/22 entries checked, 20 closely (12160 and 18226 skimmed in part).
Overall quality is high: natural 书面语, reverent, glossary terms (神, 耶和华, 圣灵, 道, 称义, 预表, 训蒙的师傅, 阿爸！父！) and CUV names (挪亚-type traps, 安得烈, 拿但业, 西门·彼得, 夏娃) are correct throughout, structure and attribution placement (` (X; see also Y)。`) follow the rules. Problems are one wrong heading, a few local meaning slips, and recurring friction where KJV and CUV wording diverge.

## Blocking
- **30351 heading 1**: "So then" rendered `### "属肉体的人"`, a duplicate of heading 2. Its bullets (about ὥστε) are then filed under the wrong phrase. Should be `"而且"` (CUV wording of Rom 8:8) or `"所以"`.

## Should-fix
- **KJV word discussed, CUV word substituted, so the gloss becomes false in Chinese**: 12200 l.569 `"配偶"的意思是"合适的"` (the note is about English "meet"); 12224 l.842 `עצבון…译作"愁苦"` while the CUV heading says 劳苦; 12192 l.478 `"头"一词` under heading "道". Needs a rule (below).
- **Headings not CUV wording** (breaks a later match against the default Bible): 12208 h3 `田野一切走兽` (CUV: 田野一切的活物); 18202 h3 `都是由耶稣基督而来` (CUV: 由耶稣基督来的); 18210 h3/h4 `你若不是基督` (CUV: 你既不是基督); 30359 h1 `圣灵自己` (CUV has only 圣灵); 12168 h1 `神把这些光摆列` (CUV: 就把这些光摆列). 30367 h3 `谁还指望他所见的呢`: verify against CUV (I recall 盼望).
- **Overlapping headings** forced by CUV word order: 30375 h3 `为我们众人舍了` contains h4 `为我们众人`; 12184 h3 contains h4. Acceptable, but a rule should say to take only the CUV words for that KJV phrase (h3 = `舍了`).
- **Meaning slips**: 30375 l.1885 `"没有保留"或"留下"` (second gloss inverted; = 没有留下). 27594 l.1561 `直到他活着的时候` (= 只要他活着). 27594 l.1572 `不是臆测` (presumption = 僭妄, not conjecture). 12216 l.750 `"你有祸了！"` for "Alas for thee!", which the bullet says expresses *pity* (better `"哀哉，你！"`/`"唉，你怎么了！"`). 12200 l.562 quote changed "till **he** appeared" to `直到她出现` (pronoun altered inside a quotation). 18218 l.1285 "in a bodily shape" became `形状如鸽子`, which drops "bodily" (the point of the bullet) and adds "dove" (`有形有体地降下（形状仿佛鸽子）`). 30351 l.1648 "with all their mind" = 尽意, not 尽心.
- **Glossary deviations**: 18210 l.1200 `大公会` (glossary: 公会). 12184 l.1374 `(LXX、撒玛利亚文本…)` (LXX must be 七十士译本; Samaritan = 撒玛利亚五经). 12168 firmament as `空气` in prose next to `天空` in the heading (l.218, 223): inconsistent and reads as "air" to modern readers. 12224 l.835 `恩宠` (Catholic flavour; use 恩惠/眷顾).
- **Untranslated English in prose**: 18186 l.943 `Targum 翁克罗斯`, `Targum 约拿单`; 18186 l.942 `另见 Catena Aurea, Theophylact, 和 Ellicott`.
- **Ps 23 body vs heading**: 27594 heading `恩惠慈爱`, but every bullet uses 良善和怜悯, so the Chinese reader does not see the heading words being explained.

## Minor
- Parentheses around tokens switch to full-width with no space: 18218 l.1272, 1291; 18234 l.1456, 1473, 1475, 1481; 30351 l.1653 (`（Lange; 参 Ps 2:7…）`). The rule says ASCII.
- `cf.` sometimes translated (`参`, 12168, 18194) and sometimes left (`cf. Gill`, 18234 l.1456/1481). This depends on whether cf. sat inside the token; check the tokenizer so "cf."/"see also" inside attributions are localized at build time, or accept English.
- Quote marks are mixed between and within entries ("" vs “”; 12160 l.140 converted the source's “” to ""). Cosmetic.
- Translationese: 18234 l.1479 `基督徒至少，若不是犹太人，必定已完全放弃了`; 12224 l.822 `亚当最后被对待`, l.823 `最后犯过犯的`; 12208 l.670 `对神圣命令的确定可能有弱点`; 27594 l.1549 muddled "nothing else" clause.
- 18202 l.1094 `耶稣基督而来` missing 由. 18218 l.1292 `那位…的人` for Christ (→ 那一位). 18226 h5 includes CUV's `（…。）` inside the quotes: fine, but strip it for a cleaner heading. 18194 l.1011 Theophylact `提阿非拉` (non-standard). 12160 l.141/154 ASCII parens around Chinese gloss `(miqveh，"聚集")`.
- Source errors carried faithfully (18186 "John 1:6" for the Father). Not a translation issue.

## Headings and a later Bible swap
Most headings (about 85%) are exact contiguous CUV substrings, so matching them against the default Chinese Bible is easy, and the KJV phrase list is kept alongside. Two things make a swap harder: (1) bullets quote the heading wording (`"起初"一语`, `"配偶"一词`), so changing a heading leaves the bodies out of step; (2) non-CUV headings (listed above) won't match. Recommended: a build check that each zh heading is a substring of the CUV verse text, with failures flagged for review.

## Proposed edits (paste into the glossary / prompt)
- Headings: use the exact contiguous 和合本 wording of that phrase only (a substring of the CUV verse). Never borrow words that belong to a neighbouring heading. If the KJV phrase is a connective with no CUV words ("So then", "For"), use the CUV connective of that verse (而且, 因为) or translate it; never copy another heading.
- When a bullet discusses an English KJV word ("meet", "sorrow", "heads", "itself"), write it as 钦定本作"meet"（和合本作"配偶"）. Never state that the CUV word itself has the meaning being explained.
- When a bullet repeats the heading phrase, use the same 和合本 wording as the heading (Ps 23:6 goodness and mercy = 恩惠慈爱 throughout that entry).
- Never change a pronoun, tense or person inside a quotation, even if it seems odd.
- Parentheses that contain a token are always ASCII `( )` with one ASCII space before `(`; never （ ） around a token.
- firmament (raqia) | 穹苍 | in prose; headings follow CUV (Gen 1:6–8 空气, 1:14–20 天空)
- Sanhedrin | 公会 | never 大公会
- LXX | 七十士译本 | never leave "LXX" in prose; Samaritan (Pentateuch) = 撒玛利亚五经
- Targum Onkelos / Targum Jonathan / Jerusalem Targum | 昂克罗斯他尔根 / 约拿单他尔根 / 耶路撒冷他尔根 | never "Targum" in prose
- Theophylact / Bede / Sabellius / Arius | 狄奥菲拉克特 / 比德 / 撒伯流 / 亚流 |
- Catena Aurea (in prose) | 《金链》 | attribution tokens stay English
- favour (God's) | 恩惠 / 眷顾 | never 恩宠
- presumption | 僭妄 | not 臆测
- with all thy heart / soul / mind | 尽心 / 尽性 / 尽意 | Matt 22:37
- "Alas for thee!" (pity) | 哀哉！ | not 你有祸了 (= woe, judgement)
- Commentary abbreviations used in prose (EXB, CBSC, TFG, PNT, DTN) stay as written; named people and works are translated.
