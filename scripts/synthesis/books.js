'use strict';

/**
 * Book numbers (1 Genesis ... 66 Revelation) and the English spellings the
 * Synthesis uses in references, so a reference token can be rendered with a
 * target language's book name. Aliases are matched without the number prefix
 * and without a trailing dot; numbered books list the bare name ("Samuel").
 */
const BOOKS = [
  [1, 'Genesis|Gen'], [2, 'Exodus|Exod|Ex'], [3, 'Leviticus|Lev'], [4, 'Numbers|Num'], [5, 'Deuteronomy|Deut|Dt'],
  [6, 'Joshua|Josh'], [7, 'Judges|Judg'], [8, 'Ruth'], [9, '1:Samuel|Sam'], [10, '2:Samuel|Sam'],
  [11, '1:Kings|Kgs'], [12, '2:Kings|Kgs'], [13, '1:Chronicles|Chron|Chr'], [14, '2:Chronicles|Chron|Chr'],
  [15, 'Ezra'], [16, 'Nehemiah|Neh'], [17, 'Esther|Esth'], [18, 'Job'], [19, 'Psalms|Psalm|Pss|Ps'],
  [20, 'Proverbs|Prov|Pr'], [21, 'Ecclesiastes|Eccles|Eccl'], [22, 'Song of Solomon|Song of Songs|Song|Canticles'],
  [23, 'Isaiah|Isa'], [24, 'Jeremiah|Jer'], [25, 'Lamentations|Lam'], [26, 'Ezekiel|Ezek'], [27, 'Daniel|Dan'],
  [28, 'Hosea|Hos'], [29, 'Joel'], [30, 'Amos'], [31, 'Obadiah|Obad'], [32, 'Jonah'], [33, 'Micah|Mic'],
  [34, 'Nahum|Nah'], [35, 'Habakkuk|Hab'], [36, 'Zephaniah|Zeph'], [37, 'Haggai|Hag'], [38, 'Zechariah|Zech'],
  [39, 'Malachi|Mal'], [40, 'Matthew|Matt|Mt'], [41, 'Mark|Mk'], [42, 'Luke|Lk'], [43, 'John|Jn'], [44, 'Acts'],
  [45, 'Romans|Rom'], [46, '1:Corinthians|Cor'], [47, '2:Corinthians|Cor'], [48, 'Galatians|Gal'],
  [49, 'Ephesians|Eph'], [50, 'Philippians|Phil'], [51, 'Colossians|Col'], [52, '1:Thessalonians|Thess|Thes'],
  [53, '2:Thessalonians|Thess|Thes'], [54, '1:Timothy|Tim'], [55, '2:Timothy|Tim'], [56, 'Titus'], [57, 'Philemon'],
  [58, 'Hebrews|Heb'], [59, 'James|Jas'], [60, '1:Peter|Pet|Pt'], [61, '2:Peter|Pet|Pt'], [62, '1:John|Jn'],
  [63, '2:John|Jn'], [64, '3:John|Jn'], [65, 'Jude'], [66, 'Revelation|Rev'],
];

const ORD = { 1: 1, I: 1, First: 1, 2: 2, II: 2, Second: 2, 3: 3, III: 3, Third: 3 };
const byName = new Map(); // "Name" -> unnumbered book; "n Name" -> numbered book
for (const [num, spec] of BOOKS) {
  const m = /^(\d):(.*)$/.exec(spec);
  for (const a of (m ? m[2] : spec).split('|')) byName.set(m ? `${m[1]} ${a.toLowerCase()}` : a.toLowerCase(), num);
}

/** Book number for "2 Cor.", "Ps", "I Kings", ... or null. */
function bookNumber(prefix, name) {
  const key = name.replace(/\.$/, '').toLowerCase();
  if (prefix) {
    const n = ORD[prefix];
    if (n && byName.has(`${n} ${key}`)) return byName.get(`${n} ${key}`);
  }
  // "John 3" is the Gospel; "Jn" alone likewise. A bare "Samuel" etc. is not a unique book.
  return byName.has(key) ? byName.get(key) : null;
}

module.exports = { BOOKS, bookNumber };
