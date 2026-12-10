#!/usr/bin/env node
'use strict';

/**
 * Build the UNSIGNED per-language catalogs, starter packs, .biblepack archives
 * and index.json for a language wave, in the official repository's layout:
 *
 *   OUT/index.json                                  every catalog, English included
 *   OUT/modules/<lang>/catalog.json                 one per language
 *   OUT/modules/<lang>/<type>/<module_id>.db.gz     the payloads (gzip -9)
 *   OUT/modules/<lang>/packs/<pack_id>.biblepack    offline starter pack
 *
 *   BIBLE_REPO=... node scripts/languages/build-catalogs.js --work DIR [--out DIR/catalog]
 *       [--base-url https://modules.bible.keepthyheart.com/] [--date ISO] [--lang es,pt]
 *
 * Catalog entries are read from each module's own module_info (the same
 * fields the English catalog carries); `checksum` is the sha256 of the
 * decompressed .db, `attribution` is the rights holders' credit
 * (metadata.attribution) followed by the conversion note (metadata.provenance.attribution), either alone if only
 * one exists (task 0261 round 3: a SWORD Bible's credit, such as Biblica's "original work available at", was
 * hidden behind the conversion note). The .biblepack is built with the app's own
 * scripts/build-module-pack.js (manifest + bundle, never signed here), and the
 * pack's `archive` field points at --base-url. Nothing is uploaded or signed:
 * Peter signs catalog.json, index.json and pack.json with scripts/yubikey-sign.py.
 *
 * Only modules whose verification report (DIR/verify/summary.json) has no
 * FAIL are included, unless --include-failed is given; a language whose
 * starter-pack Bible is missing gets no catalog.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const app = require('./lib/app');

/** The credit shown in the catalog: the rights holders' attribution first, then how the module was converted. */
function attributionOf(meta, provenance) {
  const parts = [meta && meta.attribution, provenance && provenance.attribution].filter(Boolean);
  return parts.length ? [...new Set(parts)].join(' ') : null;
}

function parseArgs(argv) {
  const o = { config: path.join(__dirname, 'wave1.json'), baseUrl: 'https://modules.bible.keepthyheart.com/', includeFailed: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const v = () => argv[++i];
    if (a === '--work') o.work = path.resolve(v());
    else if (a === '--out') o.out = path.resolve(v());
    else if (a === '--base-url') o.baseUrl = v().replace(/\/?$/, '/');
    else if (a === '--date') o.date = v();
    else if (a === '--lang') o.langs = new Set(v().split(','));
    else if (a === '--config') o.config = path.resolve(v());
    else if (a === '--include-failed') o.includeFailed = true;
    else throw new Error(`unknown argument ${a}`);
  }
  if (!o.work) throw new Error('--work DIR is required');
  o.out = o.out || path.join(o.work, 'catalog');
  o.date = o.date || new Date().toISOString();
  return o;
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function moduleEntry(db, mod, lang, cfgLang, date, outDir) {
  const D = app.Database();
  const d = new D(db, { readonly: true });
  const info = d.prepare('SELECT * FROM module_info WHERE info_id = 1').get();
  const meta = JSON.parse(info.metadata || '{}');
  const features = [];
  let sample = null;
  if (mod.type === 'bible') {
    const hasInter = d.prepare("SELECT 1 FROM sqlite_master WHERE name = 'interlinear_word'").get();
    if (hasInter && d.prepare('SELECT 1 FROM interlinear_word LIMIT 1').get()) {
      features.push('interlinear');
      if (d.prepare("SELECT 1 FROM interlinear_word WHERE morphology IS NOT NULL AND morphology <> '' LIMIT 1").get()) features.push('morphology');
    }
    if (d.prepare("SELECT 1 FROM bible_verse WHERE formatting LIKE '%christ_words%' LIMIT 1").get()) features.push('red_letter');
    if (features.includes('interlinear')) features.push('strongs_numbers');
    const j = d.prepare('SELECT text FROM bible_verse WHERE verse_id = 43003016').get();
    if (j) sample = { verse_id: 43003016, reference: cfgLang.john_3_16_reference || 'John 3:16', text: j.text };
  }
  d.close();
  const raw = fs.readFileSync(db);
  const gz = zlib.gzipSync(raw, { level: 9 });
  const rel = `${mod.type}/${mod.module_id}.db.gz`;
  fs.mkdirSync(path.join(outDir, mod.type), { recursive: true });
  fs.writeFileSync(path.join(outDir, rel), gz);
  const provenance = meta.provenance || {};
  return {
    module_id: mod.module_id,
    module_uuid: info.module_uuid,
    module_type: info.module_type,
    format_version: info.format_version,
    name: info.full_name,
    abbreviation: info.abbreviation,
    language_code: info.language_code,
    version: info.content_version,
    description: info.description,
    author: info.author || null,
    publisher: info.publisher || null,
    year_published: info.year_published || null,
    license: info.license_spdx,
    copyright: info.copyright,
    license_url: info.license_url || null,
    attribution: attributionOf(meta, provenance),
    content_sha256: info.content_sha256,
    download_url: rel,
    download_size_bytes: gz.length,
    installed_size_bytes: raw.length,
    checksum: sha256(raw),
    features: features.sort(),
    sample_text: sample,
    tags: [mod.type],
    recommended: !!(mod.catalog && mod.catalog.recommended),
    requires_module: null,
    created_date: date,
    updated_date: date,
  };
}

function buildPack(langDir, pack, entries, o) {
  const BIBLE = app.BIBLE_REPO;
  const tool = path.join(BIBLE, 'scripts', 'build-module-pack.js');
  const dir = path.join(o.work, 'packs-src', pack.pack_id);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  for (const id of pack.module_ids) {
    const e = entries.find((x) => x.module_id === id);
    fs.copyFileSync(path.join(langDir, e.download_url), path.join(dir, path.basename(e.download_url)));
  }
  const log = path.join(o.work, 'logs', `${pack.pack_id}.pack.log`);
  const fd = fs.openSync(log, 'w');
  try {
    execFileSync(process.execPath, [tool, 'manifest', dir, '--id', pack.pack_id, '--name', pack.name, '--version', pack.version,
      '--languages', pack.languages.join(',')], { stdio: ['ignore', fd, fd] });
    const out = path.join(langDir, 'packs', `${pack.pack_id}.biblepack`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    execFileSync(process.execPath, [tool, 'bundle', dir, '--out', out], { stdio: ['ignore', fd, fd] });
    return out;
  } finally {
    fs.closeSync(fd);
  }
}

function main() {
  const o = parseArgs(process.argv.slice(2));
  const cfg = JSON.parse(fs.readFileSync(o.config, 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(o.work, 'build-manifest.json'), 'utf8'));
  const sf = path.join(o.work, 'verify', 'summary.json');
  const summary = fs.existsSync(sf) ? JSON.parse(fs.readFileSync(sf, 'utf8')) : [];
  fs.mkdirSync(path.join(o.work, 'logs'), { recursive: true });
  const indexCatalogs = [];
  // The catalogs already published (English), as wave1.json "index_existing" lists them.
  for (const c of cfg.index_existing || []) indexCatalogs.push(c);
  const built = [];
  for (const [lang, L] of Object.entries(cfg.languages)) {
    if (o.langs && !o.langs.has(lang)) continue;
    const langDir = path.join(o.out, 'modules', lang);
    fs.rmSync(langDir, { recursive: true, force: true });
    const entries = [];
    const skipped = [];
    for (const mod of cfg.modules.filter((m) => m.language === lang)) {
      const m = manifest.find((x) => x.module_id === mod.module_id);
      const s = summary.find((x) => x.module_id === mod.module_id);
      if (!m) { skipped.push(`${mod.module_id}: not built`); continue; }
      if (!s) { skipped.push(`${mod.module_id}: not verified`); continue; }
      if (s.overall === 'FAIL' && !o.includeFailed) { skipped.push(`${mod.module_id}: verification FAIL`); continue; }
      entries.push(moduleEntry(m.db, mod, lang, L, o.date, langDir));
    }
    const bibleId = L.starter_pack.module_ids[0];
    if (!entries.some((e) => e.module_id === bibleId)) {
      console.log(`${lang}: no catalog (starter Bible ${bibleId} missing; ${skipped.join('; ')})`);
      continue;
    }
    const pack = { ...L.starter_pack, module_ids: L.starter_pack.module_ids.filter((id) => entries.some((e) => e.module_id === id)) };
    pack.download_size_bytes = pack.module_ids.reduce((n, id) => n + entries.find((e) => e.module_id === id).download_size_bytes, 0);
    const catalog = {
      repository: {
        name: L.catalog.name,
        abbreviation: L.catalog.abbreviation,
        version: '1.0.0',
        url: o.baseUrl,
        last_updated: o.date,
        description: L.catalog.description,
        language: lang,
      },
      modules: entries,
      starter_packs: [pack],
    };
    const packFile = buildPack(langDir, pack, entries, o);
    const bytes = fs.readFileSync(packFile);
    pack.archive = {
      download_url: `${o.baseUrl}modules/${lang}/packs/${path.basename(packFile)}`,
      download_size_bytes: bytes.length,
      sha256: sha256(bytes),
    };
    fs.writeFileSync(path.join(langDir, 'catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
    indexCatalogs.push({ url: `modules/${lang}/catalog.json`, name: L.catalog.name, abbreviation: L.catalog.abbreviation });
    built.push(lang);
    console.log(`${lang}: ${entries.length} modules${skipped.length ? `; skipped ${skipped.join('; ')}` : ''}; pack ${pack.pack_id} (${pack.module_ids.join(', ')})`);
  }
  const index = { format: 'kth-bible-catalog-index', version: 1, catalogs: indexCatalogs };
  fs.writeFileSync(path.join(o.out, 'index.json'), JSON.stringify(index, null, 2) + '\n');
  console.log(`index.json: ${indexCatalogs.map((c) => c.abbreviation).join(', ')} (unsigned)`);
}

main();
