'use strict';

/**
 * Coding step for the machine translation of the Commentary Synthesis
 * (task 0260). Before translation every span the model must not touch is
 * replaced by an opaque token (`⟦R3⟧`); the original text of each token goes
 * into a side table per entry. After translation the tokens are replaced by
 * the English originals again, so the module is complete, and the table is
 * kept so a later pass can render references and attributions locally.
 *
 *   R  verse reference (one token per reference, a list "5:3, 5; 6:1" is one)
 *   A  attribution: a whole "(CBSC; see also Gill)" block, parentheses
 *      included, or, inside a free-text parenthesis, one source name
 *   T  fixed title: T0 "Commentary Synthesis" (heading suffix),
 *      T1 "Overall Verse Notes", T2 "Word and Phrase Notes"
 *   L  a Setext underline line ("=====", "-----")
 *
 * The KJV phrases of `### "phrase"` headings are translated; the English
 * originals are kept in the side table (`kjv`, in order of appearance).
 *
 * Side table shape: { tokens: { R1: "Acts 17:26", A1: "(CBSC; ...)" ... }, kjv: [...] }
 */

const BOOKS = [
  'Genesis', 'Gen', 'Exodus', 'Exod', 'Ex', 'Leviticus', 'Lev', 'Numbers', 'Num', 'Deuteronomy', 'Deut', 'Dt',
  'Joshua', 'Josh', 'Judges', 'Judg', 'Ruth', 'Samuel', 'Sam', 'Kings', 'Kgs', 'Chronicles', 'Chron', 'Chr',
  'Ezra', 'Nehemiah', 'Neh', 'Esther', 'Esth', 'Job', 'Psalms', 'Psalm', 'Pss', 'Ps', 'Proverbs', 'Prov', 'Pr',
  'Ecclesiastes', 'Eccles', 'Eccl', 'Song of Solomon', 'Song of Songs', 'Song', 'Canticles', 'Isaiah', 'Isa',
  'Jeremiah', 'Jer', 'Lamentations', 'Lam', 'Ezekiel', 'Ezek', 'Daniel', 'Dan', 'Hosea', 'Hos', 'Joel', 'Amos',
  'Obadiah', 'Obad', 'Jonah', 'Micah', 'Mic', 'Nahum', 'Nah', 'Habakkuk', 'Hab', 'Zephaniah', 'Zeph', 'Haggai',
  'Hag', 'Zechariah', 'Zech', 'Malachi', 'Mal', 'Matthew', 'Matt', 'Mt', 'Mark', 'Mk', 'Luke', 'Lk', 'John', 'Jn',
  'Acts', 'Romans', 'Rom', 'Corinthians', 'Cor', 'Galatians', 'Gal', 'Ephesians', 'Eph', 'Philippians', 'Phil',
  'Colossians', 'Col', 'Thessalonians', 'Thess', 'Thes', 'Timothy', 'Tim', 'Titus', 'Philemon', 'Hebrews', 'Heb',
  'James', 'Jas', 'Peter', 'Pet', 'Pt', 'Jude', 'Revelation', 'Rev',
].sort((a, b) => b.length - a.length);

// Commentary names and abbreviations (frequency survey of the English module).
const SOURCE_NAMES = [
  'Pulpit Commentary', 'Catena Aurea', 'Pseudo-Chrysostom', 'Aben Ezra', 'Matthew Henry', 'Matt. Henry',
  'Gill', 'MHC', 'Lange', 'CBSC', 'Pulpit', 'K&D', 'Ellicott', 'Poole', 'JFB', 'EXB', 'Calvin', 'Clarke', 'Barnes',
  'Wesley', 'PNT', 'Geneva', 'Burkitt', 'Luther', 'TFG', 'TGF', 'DTN', 'Family', 'Lightfoot', 'Abbott', 'Scofield',
  'TOD', 'Chrysostom', 'Augustine', 'Theophylact', 'Jerome', 'Bede', 'Targum', 'Starke', 'Josephus', 'Origen',
  'Kimchi', 'Bengel', 'Ambrose', 'Hengstenberg', 'Delitzsch', 'Cyril', 'Remigius', 'Hilary', 'Perowne', 'Maimonides',
  'Alford', 'Gregory', 'LXX', 'Keil', 'Rabanus', 'Jarchi', 'Henry', 'Rashi', 'Tertullian', 'Basil',
].sort((a, b) => b.length - a.length);

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\&]/g, '\\$&');
const NAME_RE = SOURCE_NAMES.map(esc).join('|');
// Words that link names inside an attribution block.
const CONNECTOR_RE = 'see also|see|cf\\.|via|as cited in|as cited by|cited in|cited by|citing|quoting|referencing|also|and|from|in|by';

const NUM = '\\d{1,3}';
const VERSE = `${NUM}[a-c]?`;
const RANGE_END = `(?:\\s?[-–—]\\s?${NUM}(?::${VERSE})?[a-c]?)?`;
const CV = `${NUM}(?::\\s?${VERSE}${RANGE_END})?`;
const MORE = `(?:\\s?[,;]\\s?(?![A-Z])${CV}(?!\\s*[A-Z]))*`;
const NUMBERED = '(?:(?:[123]|I{1,3}|First|Second|Third)\\s?)?';
const BOOK_REF = `(?<![A-Za-z])${NUMBERED}(?:${BOOKS.map(esc).join('|')})\\.?\\s?${CV}${MORE}`;
const BARE_CV = `(?<![\\w:])${NUM}:\\s?${VERSE}${RANGE_END}${MORE}(?!\\d)`;
const V_REF = `(?<![A-Za-z])vv?\\.\\s?${VERSE}${RANGE_END}(?:\\s?,\\s?${VERSE})*`;
const REF_RE = new RegExp(`${BOOK_REF}|${V_REF}|${BARE_CV}`, 'g');
const NAME_G = new RegExp(`(?<![A-Za-z])(?:${NAME_RE})(?![A-Za-z])`, 'g');
const STRICT_REST = new RegExp(`(?<![A-Za-z])(?:${CONNECTOR_RE})(?![A-Za-z])`, 'g');

const TOKEN_RE = /⟦([A-Z]\d+)⟧/g;
const TITLES = { T0: 'Commentary Synthesis', T1: 'Overall Verse Notes', T2: 'Word and Phrase Notes' };

/** Is this parenthesised text purely names, connectors and separators? */
function isStrictAttribution(inner) {
  let s = inner.replace(NAME_G, '\u0001');
  if (!s.includes('\u0001')) return false;
  s = s.replace(STRICT_REST, '').replace(/[\u0001\s;,&\-–—\[\]'’]+/g, '');
  return s === '';
}

/** Spans [start, end, kind] to be tokenised in one line, non-overlapping. */
function findSpans(line) {
  const spans = [];
  const taken = (a, b) => spans.some((s) => a < s[1] && b > s[0]);
  // Parentheses and brackets (no nesting).
  const parenRe = /\(([^()]*)\)|\[([^\[\]]*)\]/g;
  let m;
  while ((m = parenRe.exec(line))) {
    const inner = m[1] !== undefined ? m[1] : m[2];
    if (isStrictAttribution(inner)) spans.push([m.index, m.index + m[0].length, 'A']);
  }
  const parenOnly = /\(([^()]*)\)|\[([^\[\]]*)\]/g;
  while ((m = parenOnly.exec(line))) {
    if (taken(m.index, m.index + m[0].length)) continue;
    const base = m.index + 1;
    const inner = m[1] !== undefined ? m[1] : m[2];
    const nameRe = new RegExp(NAME_G.source, 'g');
    let n;
    while ((n = nameRe.exec(inner))) spans.push([base + n.index, base + n.index + n[0].length, 'A']);
  }
  const refRe = new RegExp(REF_RE.source, 'g');
  while ((m = refRe.exec(line))) {
    const a = m.index;
    let b = a + m[0].length;
    // A trailing separator or space belongs to the prose.
    while (/[\s,;]/.test(line[b - 1])) b--;
    if (!taken(a, b)) spans.push([a, b, 'R']);
  }
  return spans.sort((x, y) => x[0] - y[0]);
}

/**
 * @param {string} text  one entry's English Markdown
 * @returns {{ encoded: string, map: {tokens: Object<string,string>, kjv: string[]} }}
 */
function encodeEntry(text) {
  const tokens = {};
  const kjv = [];
  const counts = { R: 0, A: 0, L: 0 };
  const lines = text.split('\n');
  const out = lines.map((line, i) => {
    if (i === 0) {
      const m = /^(.*) Commentary Synthesis$/.exec(line);
      if (!m) throw new Error(`entry heading not recognised: ${JSON.stringify(line)}`);
      tokens.T0 = TITLES.T0;
      return `${tokenise(m[1], tokens, counts)} ⟦T0⟧`;
    }
    if (/^[=-]+$/.test(line)) {
      const id = `L${++counts.L}`;
      tokens[id] = line;
      return `⟦${id}⟧`;
    }
    if (line === TITLES.T1 || line === TITLES.T2) {
      const id = line === TITLES.T1 ? 'T1' : 'T2';
      tokens[id] = line;
      return `⟦${id}⟧`;
    }
    const h = /^### "(.*)"$/.exec(line);
    if (h) kjv.push(h[1]);
    return tokenise(line, tokens, counts);
  });
  return { encoded: out.join('\n'), map: { tokens, kjv } };
}

function tokenise(line, tokens, counts) {
  const spans = findSpans(line);
  let res = '';
  let pos = 0;
  for (const [a, b, kind] of spans) {
    res += line.slice(pos, a);
    const id = `${kind}${++counts[kind]}`;
    tokens[id] = line.slice(a, b);
    res += `⟦${id}⟧`;
    pos = b;
  }
  return res + line.slice(pos);
}

/**
 * Put the originals back. `titles` optionally overrides T0/T1/T2 with the
 * target language's fixed headings (underlines are resized to match).
 * `localise(id, original)` optionally renders R/A tokens in the target
 * language (see localise.js); without it the English originals come back.
 */
function decodeEntry(encoded, map, titles, localise) {
  const tokens = { ...map.tokens };
  if (localise) for (const id of Object.keys(tokens)) if (id[0] === 'R' || id[0] === 'A') tokens[id] = localise(id, tokens[id]);
  if (titles) for (const k of ['T0', 'T1', 'T2']) if (titles[k] && tokens[k]) tokens[k] = titles[k];
  const lines = encoded.split('\n');
  const res = lines.map((line, i) => {
    const m = /^⟦(L\d+)⟧$/.exec(line);
    if (m && titles && i > 0) {
      const prev = lines[i - 1];
      const t = /^⟦(T[12])⟧$/.exec(prev);
      if (t && titles[t[1]]) return tokens[m[1]][0].repeat(Math.max(3, [...titles[t[1]]].length));
      if (i === 1 && titles.T0) {
        const first = decodeLine(lines[0], tokens);
        return tokens[m[1]][0].repeat(Math.max(3, [...first].length));
      }
    }
    return decodeLine(line, tokens);
  });
  return res.join('\n');
}

function decodeLine(line, tokens) {
  return line.replace(TOKEN_RE, (all, id) => {
    if (!(id in tokens)) throw new Error(`unknown token ${all}`);
    return tokens[id];
  });
}

// ---- validation -----------------------------------------------------------

function lineKind(line) {
  if (line === '') return 'blank';
  if (/^⟦L\d+⟧$/.test(line) || /^⟦T[12]⟧$/.test(line)) return `fixed:${line}`;
  if (/^### "/.test(line) && /"\s*$/.test(line)) return 'h3';
  const b = /^( *\* )\S/.exec(line);
  if (b) return `bullet:${b[1]}`;
  return 'other';
}

const ENGLISH_WORDS = new Set(('the of and that which with was are his this from by for is it as be not but who he they their '
  + 'have has had were been an or on at in to us we you our them these those what when will would shall may').split(' '));
const EN_STRONG = new Set('the of and that which with was are his this from by for is not but who they their have has had were been these those what when will would shall may'.split(' '));

/** Text with tokens, Markdown markers and quoted Hebrew/Greek removed. */
function plainText(line) {
  return line.replace(TOKEN_RE, ' ').replace(/^[ *#]+/, '');
}

const SCRIPTS = {
  hi: /[ऀ-ॿ]/g,
  ru: /[Ѐ-ӿ]/g,
  ar: /[؀-ۿ]/g,
  'zh-Hans': /[一-鿿]/g,
};
const LATIN = /[A-Za-zÀ-ɏ]/g;

/**
 * Does a body line look like it is in the target language? Returns a reason
 * string when it does not, else null.
 */
function languageProblem(line, lang) {
  const t = plainText(line).replace(/[֐-׿Ͱ-Ͽἀ-῿]+/g, ' ');
  const letters = (t.match(/\p{L}/gu) || []).length;
  if (letters < 25) return null;
  const sc = SCRIPTS[lang];
  if (sc) {
    const n = (t.match(sc) || []).length;
    const share = n / letters;
    if (lang === 'zh-Hans' ? share < 0.35 : share < 0.5) return `script share ${share.toFixed(2)}`;
    return null;
  }
  const words = t.toLowerCase().match(/[a-z']+/g) || [];
  if (words.length < 6) return null;
  const en = words.filter((w) => EN_STRONG.has(w)).length / words.length;
  if (en > 0.15) return `English share ${en.toFixed(2)}`;
  return null;
}

/** Lower-case, drop punctuation, quotes and spaces: the comparison form for heading-in-verse checks. */
function normaliseQuote(t) {
  return t.toLowerCase().normalize('NFC').replace(/[\s\p{P}\p{S}\u200b-\u200d]+/gu, '');
}

/**
 * Validate one translated entry against its source encoding.
 * opts.verseText: the default Bible's text of the verse; every `### "..."` heading must be a quote from it.
 * @returns {string[]} problems; empty when the entry passes
 */
function validateTranslation(srcEncoded, outEncoded, lang, opts = {}) {
  const problems = [];
  if (typeof outEncoded !== 'string' || outEncoded.trim() === '') return ['empty output'];
  const want = [...srcEncoded.matchAll(TOKEN_RE)].map((m) => m[1]);
  const got = [...outEncoded.matchAll(TOKEN_RE)].map((m) => m[1]);
  const gotCount = {};
  for (const g of got) gotCount[g] = (gotCount[g] || 0) + 1;
  const wantSet = new Set(want);
  const missing = want.filter((w) => !gotCount[w]);
  const dup = Object.keys(gotCount).filter((g) => gotCount[g] > 1);
  const extra = Object.keys(gotCount).filter((g) => !wantSet.has(g));
  if (missing.length) problems.push(`missing tokens: ${missing.slice(0, 8).join(' ')}${missing.length > 8 ? ` (+${missing.length - 8})` : ''}`);
  if (dup.length) problems.push(`duplicated tokens: ${dup.slice(0, 8).join(' ')}`);
  if (extra.length) problems.push(`unknown tokens: ${extra.slice(0, 8).join(' ')}`);
  const stray = outEncoded.replace(TOKEN_RE, '').match(/[⟦⟧]/g);
  if (stray) problems.push('malformed token brackets');

  const sl = srcEncoded.replace(/\n+$/, '').split('\n');
  const ol = outEncoded.replace(/\n+$/, '').split('\n');
  const sk = sl.map(lineKind);
  const ok = ol.map(lineKind);
  if (sk.length !== ok.length) {
    problems.push(`line count ${ok.length}, expected ${sl.length}`);
  } else {
    for (let i = 0; i < sk.length; i++) {
      if (sk[i] !== ok[i]) { problems.push(`line ${i + 1} is ${ok[i]}, expected ${sk[i]}`); break; }
      if (sk[i].startsWith('fixed:') && sl[i] !== ol[i]) { problems.push(`line ${i + 1} changed`); break; }
    }
    if (sl[0] !== ol[0]) problems.push('heading line changed');
  }
  if (problems.length) return problems;

  // Headings must quote the default Bible's verse text exactly (task 0260 round 2).
  if (opts.verseText) {
    const verse = normaliseQuote(opts.verseText);
    for (let i = 0; i < ol.length; i++) {
      const h = /^### "(.*)"\s*$/.exec(ol[i]);
      if (!h) continue;
      const q = normaliseQuote(h[1]);
      if (q && !verse.includes(q)) { problems.push(`heading ${JSON.stringify(h[1])} is not in the verse text`); if (problems.length > 4) break; }
    }
  }
  if (problems.length) return problems;

  // Translatable content.
  let bad = 0;
  let body = 0;
  let srcChars = 0;
  let outChars = 0;
  for (let i = 0; i < ol.length; i++) {
    if (!ok[i].startsWith('bullet') && ok[i] !== 'h3') continue;
    srcChars += plainText(sl[i]).length;
    outChars += plainText(ol[i]).length;
    if (!plainText(ol[i]).trim()) { problems.push(`line ${i + 1} has no text`); continue; }
    body++;
    if (!opts.skipLanguage && languageProblem(ol[i], lang)) bad++;
  }
  if (body && bad / body > 0.15) problems.push(`${bad} of ${body} lines do not look like ${lang}`);
  const ratio = outChars / Math.max(1, srcChars);
  const lo = lang === 'zh-Hans' ? 0.12 : 0.4;
  if (!opts.skipLanguage && (ratio < lo || ratio > 4)) problems.push(`length ratio ${ratio.toFixed(2)}`);
  return problems;
}

module.exports = {
  encodeEntry, decodeEntry, validateTranslation, normaliseQuote, languageProblem, isStrictAttribution, TOKEN_RE, TITLES,
};
