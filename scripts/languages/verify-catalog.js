#!/usr/bin/env node
'use strict';

/**
 * Per-catalog verification report for the unsigned catalogs build-catalogs.js
 * writes, through the app checkout's own parsers where it has them.
 *
 *   BIBLE_REPO=... node scripts/languages/verify-catalog.js --work DIR [--catalog-dir DIR/catalog]
 *       [--english FILE] [--config wave1.json]
 *
 * Writes DIR/verify/catalog-<lang>.md and DIR/verify/index.md. Checks:
 *   - index.json parses with the desktop's parseCatalogIndex (CatalogIndex.ts),
 *     nothing rejected, English still listed
 *   - every entry has the CatalogModule fields (read from the app's
 *     CatalogTypes.ts), with the right JSON types
 *   - checksum (sha256 of the decompressed .db), download/installed sizes,
 *     format_version and content_sha256 match the files
 *   - license, license_url and attribution are filled; language_code is the contract's
 *   - sample_text is John 3:16 from the module itself
 *   - abbreviations unique across all catalogs, English included (--english,
 *     default DIR/reference/catalog-en.json, fetched by build.js)
 *   - starter packs parse with the app's parseStarterPacks (lowercase pack_id),
 *     every module_id resolves in the same catalog, languages are the contract's,
 *     and the .biblepack matches its archive fields and holds exactly the
 *     pack's modules (pack.json hashes)
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const app = require('./lib/app');

const CONTRACT_LANGUAGES = {
  es: ['es'], hi: ['hi'], pt: ['pt', 'pt-BR', 'pt-PT'], ru: ['ru'], 'zh-Hans': ['zh-Hans', 'zh-CN', 'zh-SG'],
};

function parseArgs(argv) {
  const o = { config: path.join(__dirname, 'wave1.json') };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const v = () => argv[++i];
    if (a === '--work') o.work = path.resolve(v());
    else if (a === '--catalog-dir') o.dir = path.resolve(v());
    else if (a === '--english') o.english = path.resolve(v());
    else if (a === '--config') o.config = path.resolve(v());
    else throw new Error(`unknown argument ${a}`);
  }
  if (!o.work) throw new Error('--work DIR is required');
  o.dir = o.dir || path.join(o.work, 'catalog');
  o.english = o.english || path.join(o.work, 'reference', 'catalog-en.json');
  return o;
}

const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

/** CatalogModule's fields from the app's CatalogTypes.ts: name -> { optional, type text }. */
function catalogModuleFields() {
  const src = fs.readFileSync(path.join(app.BIBLE_REPO, 'packages/core/src/Data/Core/CatalogTypes.ts'), 'utf8');
  const body = /export interface CatalogModule \{([\s\S]*?)\n\}/.exec(src)[1].replace(/\/\*[\s\S]*?\*\//g, '');
  const fields = {};
  for (const m of body.matchAll(/^\s*([a-z_]+)(\?)?:\s*([^;]+);/gm)) fields[m[1]] = { optional: !!m[2], type: m[3].trim() };
  return fields;
}

function typeOk(value, type) {
  const alts = type.split('|').map((t) => t.trim());
  return alts.some((t) => {
    if (t === 'null') return value === null;
    if (t === 'string' || t === 'ModuleType' || t === 'CompressionCodec') return typeof value === 'string';
    if (t === 'number') return typeof value === 'number' && Number.isFinite(value);
    if (t === 'boolean') return typeof value === 'boolean';
    if (t === 'string[]') return Array.isArray(value) && value.every((x) => typeof x === 'string');
    if (t === 'SampleText') return value && typeof value === 'object' && Number.isInteger(value.verse_id) && typeof value.reference === 'string' && typeof value.text === 'string';
    return true;
  });
}

function zipEntries(buf) {
  // Central directory: enough to list names and sizes (no extraction).
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = [];
  for (let i = 0; i < count; i++) {
    const nameLen = buf.readUInt16LE(p + 28); const extra = buf.readUInt16LE(p + 30); const comment = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42); const method = buf.readUInt16LE(p + 10); const csize = buf.readUInt32LE(p + 20);
    const name = buf.slice(p + 46, p + 46 + nameLen).toString('utf8');
    const lName = buf.readUInt16LE(local + 26); const lExtra = buf.readUInt16LE(local + 28);
    const start = local + 30 + lName + lExtra;
    const raw = buf.slice(start, start + csize);
    out.push({ name, data: method === 0 ? raw : zlib.inflateRawSync(raw) });
    p += 46 + nameLen + extra + comment;
  }
  return out;
}

function checkCatalog(lang, file, o, ctx) {
  const core = app.appCore();
  const lines = [];
  const problems = [];
  const warn = [];
  const cat = JSON.parse(fs.readFileSync(file, 'utf8'));
  const dir = path.dirname(file);
  const fields = ctx.fields;
  const r = cat.repository || {};
  lines.push(`- repository: ${r.name} (${r.abbreviation}), language ${r.language}, version ${r.version}, url ${r.url}`);
  if (r.language !== lang) problems.push(`repository.language ${r.language} is not ${lang}`);
  for (const k of ['name', 'abbreviation', 'version', 'url', 'last_updated', 'description', 'language']) if (typeof r[k] !== 'string' || !r[k]) problems.push(`repository.${k} missing`);
  lines.push('', '| module | type | abbr | checksum | sizes | format | content_sha256 | licence fields | sample_text |', '|---|---|---|---|---|---|---|---|---|');
  const D = app.Database();
  for (const m of cat.modules) {
    const row = [m.module_id, m.module_type, m.abbreviation];
    for (const [k, f] of Object.entries(fields)) {
      if (!(k in m)) { if (!f.optional) problems.push(`${m.module_id}: missing ${k}`); continue; }
      if (!typeOk(m[k], f.type)) problems.push(`${m.module_id}: ${k} is not ${f.type}`);
    }
    for (const k of Object.keys(m)) if (!(k in fields) && !['module_uuid', 'copyright', 'content_sha256'].includes(k)) warn.push(`${m.module_id}: extra field ${k}`);
    const gzPath = path.join(dir, m.download_url);
    let ok = fs.existsSync(gzPath);
    if (!ok) { problems.push(`${m.module_id}: ${m.download_url} not found`); lines.push(`| ${row.join(' | ')} | file missing | | | | | |`); continue; }
    const gz = fs.readFileSync(gzPath);
    const raw = zlib.gunzipSync(gz);
    const ck = sha256(raw) === m.checksum;
    const sizes = gz.length === m.download_size_bytes && raw.length === m.installed_size_bytes;
    const tmp = path.join(o.work, 'tmp', `catalog-check-${m.module_id}.db`);
    fs.mkdirSync(path.dirname(tmp), { recursive: true });
    fs.writeFileSync(tmp, raw);
    const d = new D(tmp, { readonly: true });
    const info = d.prepare('SELECT * FROM module_info WHERE info_id = 1').get();
    const fmt = info.format_version === m.format_version;
    const cs = info.content_sha256 === m.content_sha256;
    const lic = !!(m.license && m.license_url && m.attribution) && m.license === info.license_spdx;
    let sample = 'n/a';
    if (m.module_type === 'bible') {
      const j = d.prepare('SELECT text FROM bible_verse WHERE verse_id = 43003016').get();
      sample = m.sample_text && j && m.sample_text.verse_id === 43003016 && m.sample_text.text === j.text ? 'ok' : 'MISMATCH';
      if (sample !== 'ok') problems.push(`${m.module_id}: sample_text is not the module's John 3:16`);
    }
    d.close();
    fs.rmSync(tmp, { force: true });
    if (!ck) problems.push(`${m.module_id}: checksum differs`);
    if (!sizes) problems.push(`${m.module_id}: sizes differ`);
    if (!fmt) problems.push(`${m.module_id}: format_version differs`);
    if (!cs) problems.push(`${m.module_id}: content_sha256 differs`);
    if (!lic) problems.push(`${m.module_id}: license/license_url/attribution missing or license differs from module_info`);
    if (m.language_code !== lang) problems.push(`${m.module_id}: language_code ${m.language_code}, contract says ${lang}`);
    if (ctx.abbrs.has(m.abbreviation)) problems.push(`${m.module_id}: abbreviation ${m.abbreviation} already used by ${ctx.abbrs.get(m.abbreviation)}`);
    ctx.abbrs.set(m.abbreviation, `${lang}/${m.module_id}`);
    if (ctx.uuids.has(m.module_uuid)) problems.push(`${m.module_id}: module_uuid already used by ${ctx.uuids.get(m.module_uuid)}`);
    ctx.uuids.set(m.module_uuid, `${lang}/${m.module_id}`);
    lines.push(`| ${row.join(' | ')} | ${ck ? 'ok' : 'DIFFERS'} | ${sizes ? 'ok' : 'DIFFER'} | ${fmt ? m.format_version : 'DIFFERS'} | ${cs ? 'ok' : 'DIFFERS'} | ${lic ? `${m.license}` : 'MISSING'} | ${sample} |`);
  }
  // Starter packs, through the app's own parser.
  const parsed = core.parseStarterPacks(cat.starter_packs);
  lines.push('', `- parseStarterPacks: ${parsed.packs.length} accepted, ${parsed.rejected.length} rejected`);
  for (const rj of parsed.rejected) problems.push(`starter pack #${rj.index} rejected: ${rj.errors.join(' ')}`);
  if ((cat.starter_packs || []).length !== parsed.packs.length) problems.push('a starter pack was dropped by the parser');
  for (const p of parsed.packs) {
    const ids = new Set(cat.modules.map((m) => m.module_id));
    const unresolved = p.module_ids.filter((id) => !ids.has(id));
    lines.push(`- pack ${p.pack_id}: languages ${JSON.stringify(p.languages)}, modules ${p.module_ids.join(', ')}${unresolved.length ? `; UNRESOLVED ${unresolved.join(', ')}` : ''}`);
    if (unresolved.length) problems.push(`pack ${p.pack_id}: unresolved ${unresolved.join(', ')}`);
    if (p.pack_id !== `starter-${lang.toLowerCase()}`) problems.push(`pack_id ${p.pack_id} is not starter-${lang.toLowerCase()}`);
    if (JSON.stringify(p.languages) !== JSON.stringify(CONTRACT_LANGUAGES[lang])) problems.push(`pack languages ${JSON.stringify(p.languages)} differ from the contract ${JSON.stringify(CONTRACT_LANGUAGES[lang])}`);
    const sum = p.module_ids.reduce((n, id) => n + (cat.modules.find((m) => m.module_id === id) || {}).download_size_bytes, 0);
    if (p.download_size_bytes != null && p.download_size_bytes !== sum) problems.push(`pack ${p.pack_id}: download_size_bytes ${p.download_size_bytes}, modules sum to ${sum}`);
    if (!p.archive) { warn.push(`pack ${p.pack_id}: no archive`); continue; }
    const local = path.join(dir, 'packs', path.basename(new URL(p.archive.download_url).pathname));
    if (!fs.existsSync(local)) { problems.push(`pack ${p.pack_id}: ${local} missing`); continue; }
    const buf = fs.readFileSync(local);
    const archOk = sha256(buf) === p.archive.sha256 && buf.length === p.archive.download_size_bytes;
    const entries = zipEntries(buf);
    const pj = entries.find((e) => e.name === 'pack.json');
    const manifest = pj ? JSON.parse(pj.data.toString('utf8')) : null;
    const files = entries.filter((e) => e.name !== 'pack.json' && e.name !== 'pack.json.sig');
    const want = p.module_ids.map((id) => path.basename(cat.modules.find((m) => m.module_id === id).download_url)).sort();
    const have = files.map((f) => f.name).sort();
    let hashOk = !!manifest;
    if (manifest) {
      for (const f of files) {
        const e = (manifest.modules || manifest.files || []).find((x) => (x.file || x.name || x.path) === f.name);
        if (!e || e.sha256 !== sha256(f.data)) hashOk = false;
      }
    }
    const sig = entries.some((e) => e.name === 'pack.json.sig');
    lines.push(`- archive ${path.basename(local)}: ${buf.length} bytes; sha256/size match the catalog: ${archOk}; files ${have.join(', ')}; pack.json hashes match: ${hashOk}; signed: ${sig} (unsigned by design)`);
    if (!archOk) problems.push(`pack ${p.pack_id}: archive sha256/size differ`);
    if (JSON.stringify(have) !== JSON.stringify(want)) problems.push(`pack ${p.pack_id}: archive holds ${have.join(', ')}, pack lists ${want.join(', ')}`);
    if (!hashOk) problems.push(`pack ${p.pack_id}: pack.json hashes do not match the files`);
  }
  return { lines, problems, warn };
}

function main() {
  const o = parseArgs(process.argv.slice(2));
  const out = path.join(o.work, 'verify');
  fs.mkdirSync(out, { recursive: true });
  const ctx = { fields: catalogModuleFields(), abbrs: new Map(), uuids: new Map() };
  if (fs.existsSync(o.english)) {
    for (const m of JSON.parse(fs.readFileSync(o.english, 'utf8')).modules) { ctx.abbrs.set(m.abbreviation, `en/${m.module_id}`); ctx.uuids.set(m.module_uuid, `en/${m.module_id}`); }
  } else {
    console.log(`note: ${o.english} not found; abbreviation uniqueness checked only among the new catalogs`);
  }
  // index.json through the desktop's own parser.
  const idxFile = path.join(o.dir, 'index.json');
  const { parseCatalogIndex } = app.loadAppTs('apps/desktop/electron/services/CatalogIndex.ts');
  const base = 'https://modules.bible.keepthyheart.com/';
  const idx = parseCatalogIndex(fs.readFileSync(idxFile, 'utf8'), `${base}index.json`, base);
  const idxLines = [`# Verification: index.json`, '', `- parseCatalogIndex (apps/desktop/electron/services/CatalogIndex.ts): ${idx.entries.length} catalogs, ${idx.rejected.length} rejected`, ...idx.entries.map((e) => `  - ${e.abbreviation}: ${e.url} (${e.name})`), ...idx.rejected.map((r) => `  - REJECTED: ${r}`), `- English still listed: ${idx.entries.some((e) => e.abbreviation === 'OFFICIAL-EN')}`, '- unsigned: index.json.sig is Peter\'s step (scripts/yubikey-sign.py)'];
  const idxOk = !idx.rejected.length && idx.entries.some((e) => e.abbreviation === 'OFFICIAL-EN');
  fs.writeFileSync(path.join(out, 'index.md'), `${idxLines.join('\n').replace('# Verification: index.json', `# Verification: index.json: ${idxOk ? 'PASS' : 'FAIL'}`)}\n`);
  console.log(`index.json: ${idxOk ? 'PASS' : 'FAIL'}`);
  let failed = !idxOk;
  for (const e of idx.entries) {
    const lang = e.url.replace(base, '').split('/')[1];
    if (lang === 'en') continue;
    const file = path.join(o.dir, 'modules', lang, 'catalog.json');
    const r = checkCatalog(lang, file, o, ctx);
    const status = r.problems.length ? 'FAIL' : r.warn.length ? 'WARN' : 'PASS';
    if (r.problems.length) failed = true;
    const md = [`# Verification: catalog ${lang}: ${status}`, '', `- file: \`${file}\``, `- app revision: ${app.appRevision()}; run ${new Date().toISOString()}`, '',
      ...(r.problems.length ? ['## Problems', '', ...r.problems.map((p) => `- ${p}`), ''] : []),
      ...(r.warn.length ? ['## Warnings', '', ...r.warn.map((p) => `- ${p}`), ''] : []),
      '## Checks', '', ...r.lines, ''];
    fs.writeFileSync(path.join(out, `catalog-${lang}.md`), md.join('\n'));
    console.log(`catalog ${lang}: ${status}${r.problems.length ? ` (${r.problems.length} problems)` : ''}`);
  }
  process.exit(failed ? 1 : 0);
}

main();
