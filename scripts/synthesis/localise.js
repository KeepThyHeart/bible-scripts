'use strict';

/**
 * Localisation pass (task 0260): renders the reference and attribution tokens
 * of a decoded entry in a language's own book names and connector words. Run
 * at module build time over the token map, so nothing is re-translated.
 * Locale data: locales/<lang>.json = { books: {n: name}, v, vv, connectors, names, psalms }.
 */

const fs = require('fs');
const path = require('path');
const { bookNumber } = require('./books');

const LOCALES = {};
function locale(lang) {
  if (!LOCALES[lang]) LOCALES[lang] = JSON.parse(fs.readFileSync(path.join(__dirname, 'locales', `${lang}.json`), 'utf8'));
  return LOCALES[lang];
}

// KJV (Hebrew) psalm number -> Synodal/LXX number, for Russian references.
function psalmToSynodal(n) {
  if (n <= 8 || n >= 148) return n;
  if (n === 9) return 9;
  if (n === 10) return 9;
  if (n <= 113) return n - 1;
  if (n === 114 || n === 115) return 113;
  if (n === 116) return 114;
  if (n <= 146) return n - 1;
  return 146;
}

const REF_BOOK = /^((?:[123]\s?|(?:I{1,3}|First|Second|Third)\s))?([A-Za-z]+(?: of [A-Za-z]+)?)(\.?)\s?(.*)$/;

/** Render one reference token ("Acts 17:26", "v.22", "vv. 5, 7", "6:11") for `lang`. */
function localiseRef(orig, lang) {
  const loc = locale(lang);
  const v = /^(vv?)\.\s?(.*)$/.exec(orig);
  if (v) return (v[1] === 'v' ? loc.v : loc.vv).replace('{n}', v[2]);
  const m = REF_BOOK.exec(orig);
  if (!m) return orig;
  const prefix = m[1] ? m[1].trim() : '';
  const num = bookNumber(prefix, m[2]);
  if (!num || !loc.books[num]) return orig;
  let rest = m[4];
  if (lang === 'ru' && num === 19) {
    rest = rest.replace(/^(\d{1,3})/, (d) => String(psalmToSynodal(+d)));
  }
  return `${loc.books[num]} ${rest}`.trim();
}

/** Render an attribution token: connectors and well-known names; commentary abbreviations stay. */
function localiseAttribution(orig, lang) {
  if (!orig.startsWith('(') && !orig.startsWith('[')) {
    const loc = locale(lang);
    return loc.names[orig] || orig;
  }
  const loc = locale(lang);
  let s = orig;
  // Hindi puts the postposition last: "(A, via B)" -> "(A, B के द्वारा)".
  if (lang === 'hi') s = s.replace(/,?\s*\bvia\s+([^;,)\]]+)/g, ', $1 \u0915\u0947 \u0926\u094d\u0935\u093e\u0930\u093e');
  const keys = Object.keys(loc.connectors).sort((a, b) => b.length - a.length);
  const re = new RegExp(`(?<![A-Za-z])(${keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![A-Za-z])`, 'g');
  s = s.replace(re, (k) => loc.connectors[k]);
  const nk = Object.keys(loc.names).sort((a, b) => b.length - a.length);
  if (nk.length) {
    const nre = new RegExp(`(?<![A-Za-z])(${nk.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![A-Za-z])`, 'g');
    s = s.replace(nre, (k) => loc.names[k]);
  }
  return s;
}

/** Callback for decodeEntry's `localise` option. */
function localiser(lang) {
  return (id, orig) => {
    if (id[0] === 'R') return localiseRef(orig, lang);
    if (id[0] === 'A') return localiseAttribution(orig, lang);
    return orig;
  };
}

module.exports = { locale, localiseRef, localiseAttribution, localiser, psalmToSynodal };
