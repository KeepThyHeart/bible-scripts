/**
 * Tests for scripts/synthesis/coding.js. Run: node scripts/synthesis/coding.test.js
 * Set SYNTHESIS_ENTRIES to a JSONL dump ({id,t} per line) to also round-trip a whole module.
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const c = require('./coding');

let passed = 0;
let failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`  ok   ${name}`); } catch (err) {
    failed++; console.log(`  FAIL ${name}\n       ${err.message}`);
  }
}

const SAMPLE = [
  '1 Chronicles 1:1 Commentary Synthesis',
  '===============================',
  '',
  'Overall Verse Notes',
  '-------------------',
  '  * Taken from Genesis 5:3-32 (CBSC; see also Gill, Pulpit).',
  '  * Echoing Genesis 1’s pattern (Ellicott; cf. MHC’s emphasis on grace), see Luke 3:34–38, v.22 and 6:11.',
  '  * Chosen line (Acts 17:26) and Rom. 8:1, 2; 2 Cor. 5:17 follow.',
  '',
  'Word and Phrase Notes',
  '---------------------',
  '### "Adam"',
  '    * nested point (Wesley; EXB).',
  '',
].join('\n');

test('encode turns refs, attributions, titles and underlines into tokens', () => {
  const { encoded, map } = c.encodeEntry(SAMPLE);
  assert.ok(encoded.startsWith('⟦R1⟧ ⟦T0⟧\n⟦L1⟧\n'));
  assert.strictEqual(map.tokens.R1, '1 Chronicles 1:1');
  assert.strictEqual(map.tokens.A1, '(CBSC; see also Gill, Pulpit)');
  assert.ok(Object.values(map.tokens).includes('Luke 3:34–38'));
  assert.ok(Object.values(map.tokens).includes('v.22'));
  assert.ok(Object.values(map.tokens).includes('6:11'));
  assert.ok(Object.values(map.tokens).includes('Rom. 8:1, 2'));
  assert.ok(Object.values(map.tokens).includes('2 Cor. 5:17'));
  assert.deepStrictEqual(map.kjv, ['Adam']);
  assert.ok(!/Gill|CBSC|Genesis/.test(encoded.replace(/MHC/, '')));
});

test('free-text parenthesis keeps its prose and tokenises names only', () => {
  const { encoded, map } = c.encodeEntry(SAMPLE);
  assert.ok(encoded.includes('(⟦A'));
  assert.ok(encoded.includes('’s emphasis on grace)'));
  assert.ok(Object.values(map.tokens).includes('MHC'));
});

test('decode restores the source byte for byte', () => {
  const { encoded, map } = c.encodeEntry(SAMPLE);
  assert.strictEqual(c.decodeEntry(encoded, map), SAMPLE);
});

test('decode with localised titles resizes the underlines', () => {
  const { encoded, map } = c.encodeEntry(SAMPLE);
  const out = c.decodeEntry(encoded, map, { T0: 'Síntesis', T1: 'Notas', T2: 'Notas de palabras' });
  const lines = out.split('\n');
  assert.strictEqual(lines[0], '1 Chronicles 1:1 Síntesis');
  assert.strictEqual(lines[1], '='.repeat(lines[0].length));
  assert.strictEqual(lines[3], 'Notas');
  assert.strictEqual(lines[4], '-----');
});

test('encode rejects an unknown heading', () => {
  assert.throws(() => c.encodeEntry('Something else\n====\n'));
});

const GOOD_ES = [
  '⟦R1⟧ ⟦T0⟧', '⟦L1⟧', '', '⟦T1⟧', '⟦L2⟧',
].join('\n');

function fixture() {
  const { encoded, map } = c.encodeEntry(SAMPLE);
  return { encoded, map };
}

test('validator accepts the source itself (language check off)', () => {
  const { encoded } = fixture();
  assert.deepStrictEqual(c.validateTranslation(encoded, encoded, 'es', { skipLanguage: true }), []);
});

test('validator catches missing, duplicated and invented tokens', () => {
  const { encoded } = fixture();
  const miss = encoded.replace('⟦A1⟧', '');
  assert.ok(c.validateTranslation(encoded, miss, 'es', { skipLanguage: true }).some((p) => /missing/.test(p)));
  const dup = encoded.replace('⟦A1⟧', '⟦A1⟧ ⟦A1⟧');
  assert.ok(c.validateTranslation(encoded, dup, 'es', { skipLanguage: true }).some((p) => /duplicated/.test(p)));
  const inv = encoded.replace('⟦A1⟧', '⟦A1⟧⟦A99⟧');
  assert.ok(c.validateTranslation(encoded, inv, 'es', { skipLanguage: true }).some((p) => /unknown/.test(p)));
  const bracket = encoded.replace('⟦A1⟧', '⟦A1');
  assert.ok(c.validateTranslation(encoded, bracket, 'es', { skipLanguage: true }).length > 0);
});

test('validator catches changed structure', () => {
  const { encoded } = fixture();
  const noBlank = encoded.replace('\n\n', '\n');
  assert.ok(c.validateTranslation(encoded, noBlank, 'es', { skipLanguage: true }).length > 0);
  const bullet = encoded.replace('  * Taken', '- Taken');
  assert.ok(c.validateTranslation(encoded, bullet, 'es', { skipLanguage: true }).length > 0);
  const h3 = encoded.replace('### "Adam"', 'Adam');
  assert.ok(c.validateTranslation(encoded, h3, 'es', { skipLanguage: true }).length > 0);
  const heading = encoded.replace('⟦R1⟧ ⟦T0⟧', '⟦R1⟧ Sintesis ⟦T0⟧');
  assert.ok(c.validateTranslation(encoded, heading, 'es', { skipLanguage: true }).length > 0);
});

test('language check: untranslated English fails, Spanish and Hindi pass', () => {
  const en = 'The verse starts a genealogy that connects the history to the remote past, which was the custom of the East.';
  const es = 'El versículo comienza una genealogía que conecta la historia con el pasado remoto, según la costumbre oriental.';
  const hi = 'यह पद एक वंशावली से शुरू होता है जो इतिहास को सुदूर अतीत से जोड़ता है, जैसा कि पूर्वी रीति थी।';
  const zh = '这节经文开始了一份家谱，把历史与遥远的过去联系起来，这是东方的习俗，并且显明了神的拣选与保守。';
  const ru = 'Стих начинается с родословия, которое связывает историю с далёким прошлым согласно восточному обычаю.';
  assert.ok(c.languageProblem(`  * ${en}`, 'es'));
  assert.strictEqual(c.languageProblem(`  * ${es}`, 'es'), null);
  assert.ok(c.languageProblem(`  * ${en}`, 'hi'));
  assert.strictEqual(c.languageProblem(`  * ${hi}`, 'hi'), null);
  assert.strictEqual(c.languageProblem(`  * ${zh}`, 'zh-Hans'), null);
  assert.strictEqual(c.languageProblem(`  * ${ru}`, 'ru'), null);
  assert.ok(c.languageProblem(`  * ${es}`, 'ru'));
});

test('attribution detection', () => {
  assert.ok(c.isStrictAttribution('CBSC; see also Gill, Pulpit'));
  assert.ok(c.isStrictAttribution('Theophylact via Catena Aurea'));
  assert.ok(c.isStrictAttribution('as cited in Gill'));
  assert.ok(!c.isStrictAttribution('Ellicott; cf. MHC’s emphasis on grace'));
  assert.ok(!c.isStrictAttribution('Acts 17:26'));
});

test('a source heading with a trailing space is still a heading (entry 13527)', () => {
  const p = c.validateTranslation('### "and go" \n  * a bullet', '### "चले जाओ"\n  * एक बिंदु', 'hi', { skipLanguage: true });
  assert.ok(!p.some((x) => /is h3, expected other/.test(x)), p.join(' | '));
});

if (process.env.SYNTHESIS_ENTRIES) {
  test('round trip of every entry in SYNTHESIS_ENTRIES is byte-identical', () => {
    let n = 0;
    for (const line of fs.readFileSync(process.env.SYNTHESIS_ENTRIES, 'utf8').split('\n')) {
      if (!line) continue;
      const d = JSON.parse(line);
      const { encoded, map } = c.encodeEntry(d.t);
      assert.strictEqual(c.decodeEntry(encoded, map), d.t, `entry ${d.id}`);
      assert.deepStrictEqual(c.validateTranslation(encoded, encoded, 'en', { skipLanguage: true }), [], `entry ${d.id}`);
      n++;
    }
    console.log(`       ${n} entries`);
  });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

