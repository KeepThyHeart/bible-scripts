/** Tests for scripts/synthesis/localise.js and books.js. Run: node scripts/synthesis/localise.test.js */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const l = require('./localise');
const c = require('./coding');
const { bookNumber } = require('./books');

let passed = 0; let failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`  ok   ${name}`); } catch (err) { failed++; console.log(`  FAIL ${name}\n       ${err.message}`); }
}

test('every locale has 66 books and the connectors', () => {
  for (const lang of ['hi', 'es', 'pt', 'zh', 'ru']) {
    const loc = l.locale(lang);
    assert.strictEqual(Object.keys(loc.books).length, 66, lang);
    for (const k of ['see also', 'cf.', 'via']) assert.ok(loc.connectors[k], `${lang} ${k}`);
  }
});

test('book aliases', () => {
  assert.strictEqual(bookNumber('1', 'Cor'), 46);
  assert.strictEqual(bookNumber('I', 'Kings'), 11);
  assert.strictEqual(bookNumber('', 'Ps'), 19);
  assert.strictEqual(bookNumber('2', 'Jn'), 63);
  assert.strictEqual(bookNumber('', 'John'), 43);
  assert.strictEqual(bookNumber('', 'Song of Solomon'), 22);
});

test('references are rendered with local names, Russian psalms with Synodal numbers', () => {
  assert.strictEqual(l.localiseRef('1 Cor. 5:17', 'es'), '1 Corintios 5:17');
  assert.strictEqual(l.localiseRef('Ps. 23:1', 'ru'), 'Псалтирь 22:1');
  assert.strictEqual(l.localiseRef('Psalm 23:1', 'es'), 'Salmos 23:1');
  assert.strictEqual(l.localiseRef('vv. 5, 7', 'hi'), 'पद 5, 7');
  assert.strictEqual(l.localiseRef('6:11', 'es'), '6:11');
  assert.strictEqual(l.psalmToSynodal(10), 9);
  assert.strictEqual(l.psalmToSynodal(119), 118);
});

test('attribution connectors and known names are localised, abbreviations stay', () => {
  assert.strictEqual(l.localiseAttribution('(CBSC; see also Gill)', 'es'), '(CBSC; véase también Gill)');
  assert.strictEqual(l.localiseAttribution('(Theophylact via Catena Aurea)', 'ru'), '(Феофилакт через Catena Aurea)');
});

test('every reference token of the English module resolves to a book (sample file)', () => {
  const f = process.env.SYNTHESIS_ENTRIES;
  if (!f) return;
  let bad = 0; let n = 0;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!line) continue;
    const { map } = c.encodeEntry(JSON.parse(line).t);
    for (const [id, o] of Object.entries(map.tokens)) {
      if (id[0] !== 'R' || /^(vv?\.|\d+:)/.test(o)) continue;
      n++;
      if (l.localiseRef(o, 'hi') === o) { bad++; if (bad < 8) console.log('       unresolved', o); }
    }
  }
  console.log(`       ${n} book references, ${bad} unresolved`);
  assert.ok(bad / n < 0.002);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
