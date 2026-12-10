#!/usr/bin/env node
'use strict';

/**
 * Build the modules of a language wave (scripts/languages/wave1.json) from
 * their pinned sources, with this repo's converters.
 *
 *   BIBLE_REPO=/path/to/bible node scripts/languages/build.js --work DIR [--only id,id] [--lang es]
 *
 * Per module:
 *   sword   download (sha256-pinned) -> sword2bible --uuid --source-repo ...
 *           [remap: sword2bible --source-numbering -> remap-versification.py remap with
 *            the app's table; plus libsword's own conversion and the cross-check]
 *           [realign: realign-by-strongs.py against the KJV's Strong's numbers]
 *           -> apply-module-overrides.py (module-overrides.json entry + this file's identity)
 *   door43  door43.py fetch + build -> apply-module-overrides.py -> link-references.js
 *   wikisource  wikisource.py build (pinned revisions) -> apply-module-overrides.py ->
 *           link-references.js [--numbering synodal for texts citing the Synodal Bible]
 *
 * Output: DIR/modules/<lang>/<module_id>.db, logs in DIR/logs/, remap and link
 * reports in DIR/reports/. Second copies for verification are downloaded to
 * DIR/downloads/ and converted to DIR/second/ (sword) as plain sword2bible output.
 *
 * Needs the C++ converters built (make -C tools/import/sword/{common,bible}) and a
 * Bible checkout at BIBLE_REPO with @bible/core built. Nothing is published.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { execFileSync } = require('child_process');
const { BIBLE_REPO } = require('../lib/paths');

const ROOT = path.resolve(__dirname, '..', '..');
const SWORD = path.join(ROOT, 'tools', 'import', 'sword');
const SWORD2BIBLE = path.join(SWORD, 'bible', 'sword2bible');
const OVERRIDES_TOOL = path.join(SWORD, 'bible', 'apply-module-overrides.py');
const REMAP_TOOL = path.join(SWORD, 'bible', 'remap-versification.py');
const REALIGN_TOOL = path.join(SWORD, 'bible', 'realign-by-strongs.py');
const DROP_TOOL = path.join(SWORD, 'bible', 'drop-verses.py');
const OVERRIDES = path.join(SWORD, 'data', 'module-overrides.json');
const DOOR43 = path.join(ROOT, 'tools', 'import', 'door43', 'door43.py');
const LINKER = path.join(__dirname, 'link-references.js');
const FIXER = path.join(__dirname, 'fix-text.js');
const IRV_NOTES = path.join(ROOT, 'tools', 'import', 'hindi', 'irv-notes.py');
const WIKISOURCE = path.join(ROOT, 'tools', 'import', 'wikisource', 'wikisource.py');
let CONFIG = path.join(__dirname, 'wave1.json');

function parseArgs(argv) {
  const out = { config: path.join(__dirname, 'wave1.json') };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const [k, v] = a.includes('=') ? a.split(/=(.*)/s) : [a, argv[i + 1]];
    const take = () => { if (!a.includes('=')) i++; return v; };
    if (k === '--work') out.work = path.resolve(take());
    else if (k === '--only') out.only = new Set(take().split(','));
    else if (k === '--lang') out.lang = take();
    else if (k === '--config') out.config = path.resolve(take());
    else if (k === '--help' || k === '-h') out.help = true;
    else throw new Error(`unknown argument ${a}`);
  }
  return out;
}

function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function run(cmd, args, logFile, opts = {}) {
  const fd = fs.openSync(logFile, 'a');
  fs.writeSync(fd, `\n$ ${cmd} ${args.join(' ')}\n`);
  try {
    execFileSync(cmd, args, { stdio: ['ignore', fd, fd], env: { ...process.env, BIBLE_REPO }, ...opts });
  } catch (e) {
    throw new Error(`${path.basename(cmd)} failed (exit ${e.status}); see ${logFile}`);
  } finally {
    fs.closeSync(fd);
  }
}

/** Download `url` into its own directory under DIR/downloads, checking the pinned sha256. */
function download(work, name, url, sha256, log) {
  const dir = path.join(work, 'downloads', name);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, path.basename(new URL(url).pathname));
  if (!fs.existsSync(file)) run('curl', ['-4', '-sSfL', '-m', '600', '-o', file, url], log);
  const got = sha256File(file);
  if (sha256 && got !== sha256) throw new Error(`${file}: sha256 ${got}, expected ${sha256}`);
  return { file, sha256: got };
}

function overrideEntry(mod, swordName) {
  const all = JSON.parse(fs.readFileSync(OVERRIDES, 'utf8')).modules;
  const base = (swordName && all[swordName]) || {};
  const entry = JSON.parse(JSON.stringify(base));
  entry.columns = { ...(entry.columns || {}), ...(mod.columns || {}), module_uuid: mod.module_uuid, language_code: mod.language, right_to_left: 0 };
  if (mod.description) entry.columns.description = mod.description;
  entry.metadata = { ...(entry.metadata || {}), ...(mod.metadata || {}) };
  return entry;
}

function applyOverrides(work, mod, db, swordName, log) {
  const file = path.join(work, 'tmp', `overrides-${mod.module_id}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ modules: { [mod.module_id]: overrideEntry(mod, swordName) } }, null, 1));
  run('python3', [OVERRIDES_TOOL, db, '--module', mod.module_id, '--overrides', file], log);
}

function buildSword(work, mod, log) {
  const s = mod.source;
  const { file: zip, sha256 } = download(work, s.module, s.url, s.sha256, log);
  const out = path.join(work, 'modules', mod.language, `${mod.module_id}.db`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  for (const f of [out, `${out}-wal`, `${out}-shm`]) fs.rmSync(f, { force: true });
  const repoArgs = ['--source-repo', s.repo_name, '--source-repo-url', s.repo_url, '--uuid', mod.module_uuid];
  if (s.remap) {
    const cfg = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));
    const table = path.join(BIBLE_REPO, cfg.app_tables[s.remap]);
    const tmp = path.join(work, 'tmp');
    const src = path.join(tmp, `${mod.module_id}.source-numbering.db`);
    const viaSword = path.join(tmp, `${mod.module_id}.libsword-map.db`);
    for (const f of [src, viaSword]) fs.rmSync(f, { force: true });
    run(SWORD2BIBLE, ['-i', zip, '-o', src, '--source-numbering', ...repoArgs], log);
    run(SWORD2BIBLE, ['-i', zip, '-o', viaSword, ...repoArgs], log);
    const reports = path.join(work, 'reports');
    fs.mkdirSync(reports, { recursive: true });
    run('python3', [REMAP_TOOL, 'remap', '--table', table, '--display-versification', s.remap,
      '--report', path.join(reports, `${mod.module_id}.remap.json`), src, out], log);
    run('python3', [REMAP_TOOL, 'crosscheck', out, viaSword,
      '--report', path.join(reports, `${mod.module_id}.crosscheck.json`)], log);
  } else {
    run(SWORD2BIBLE, ['-i', zip, '-o', out, ...repoArgs], log);
  }
  if (s.realign) realign(work, mod.module_id, out, s.realign, log);
  if (s.drop_verses) {
    const dv = s.drop_verses;
    run('python3', [DROP_TOOL, out, ...dv.verse_ids.flatMap((v) => ['--verse', String(v)]), '--why', dv.why, ...(dv.expect != null ? ['--expect', dv.expect] : [])], log);
  }
  applyOverrides(work, mod, out, s.module, log);
  return { out, source_sha256: sha256 };
}

/**
 * A published English module named in wave1.json "references", downloaded
 * once to DIR/reference/<name>.db (decompressed; sha256 checked when pinned).
 */
function reference(work, name, log) {
  const cfg = JSON.parse(fs.readFileSync(CONFIG, 'utf8')).references[name];
  if (!cfg) throw new Error(`unknown reference ${name}`);
  const base = path.basename(new URL(cfg.url).pathname);
  const out = path.join(work, 'reference', cfg.file || base.replace(/\.gz$/, ''));
  if (!fs.existsSync(out)) {
    const { file } = download(work, `reference-${name}`, cfg.url, null, log);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const bytes = fs.readFileSync(file);
    fs.writeFileSync(out, base.endsWith('.gz') ? zlib.gunzipSync(bytes) : bytes);
  }
  if (cfg.sha256 && sha256File(out) !== cfg.sha256) throw new Error(`${out}: sha256 differs from the pinned ${cfg.sha256}`);
  return out;
}

/** Re-cut verse boundaries against the KJV's Strong's numbers (realign-by-strongs.py). */
function realign(work, name, db, opt, log) {
  const reports = path.join(work, 'reports');
  fs.mkdirSync(reports, { recursive: true });
  const ref = reference(work, opt.reference, log);
  run('python3', [REALIGN_TOOL, db, '--reference', ref, '--report', path.join(reports, `${name}.realign.json`)], log);
}

/** mod.text_fixes (documented repairs of source defects): fix-text.js, which also refreshes content_sha256. */
function applyTextFixes(work, mod, db, log) {
  if (!mod.text_fixes || !mod.text_fixes.length) return;
  const file = path.join(work, 'tmp', `text-fixes-${mod.module_id}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(mod.text_fixes));
  run(process.execPath, [FIXER, db, file, '--report', path.join(work, 'reports', `${mod.module_id}.textfixes.json`)], log);
}

const DOOR43_BUILT = new Set();

function buildDoor43(work, mod, log) {
  const s = mod.source;
  const d43 = path.join(work, 'door43');
  const sources = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'import', 'door43', 'data', 'sources.json'), 'utf8')).sources;
  const src = sources.find((x) => x.id === s.id);
  // tN, tQ and OBS link to the language's tW articles, so a language is built
  // as a whole (door43.py orders tW first), once per run.
  if (!DOOR43_BUILT.has(src.lang)) {
    run('python3', [DOOR43, 'fetch', src.lang, '--work-dir', d43], log);
    run('python3', [DOOR43, 'build', src.lang, '--work-dir', d43], log);
    DOOR43_BUILT.add(src.lang);
  }
  const built = s.file || fs.readdirSync(path.join(d43, 'out', src.lang)).find((f) => f.startsWith(`${mod.type}_`) && f.includes(s.id.split('-')[0].toUpperCase()));
  if (!built) throw new Error(`door43 build produced no ${mod.type} module for ${s.id}`);
  const out = path.join(work, 'modules', mod.language, `${mod.module_id}.db`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.copyFileSync(path.join(d43, 'out', src.lang, built), out);
  applyOverrides(work, mod, out, null, log);
  if (mod.type === 'bible') { // aligned Bible: no reference linking; the importer leaves content_sha256 empty
    run(process.execPath, [path.join(__dirname, 'restamp-digest.js'), '--in-place', out], log);
    return { out, source_sha256: src.sha256 };
  }
  if (mod.type === 'quiz') { applyTextFixes(work, mod, out, log); return { out, source_sha256: src.sha256 }; } // questions carry their own verse_link rows
  const reports = path.join(work, 'reports');
  fs.mkdirSync(reports, { recursive: true });
  const args = [LINKER, out, '--locale', s.reference_locale, '--report', path.join(reports, `${mod.module_id}.links.json`)];
  if (s.reference_locale_file) args.push('--locale-file', path.join(ROOT, s.reference_locale_file));
  run(process.execPath, args, log);
  applyTextFixes(work, mod, out, log);
  return { out, source_sha256: src.sha256 };
}

/** A Wikisource transcription (tools/import/wikisource): wikisource.py build -> overrides -> link-references.js. */
function buildWikisource(work, mod, log) {
  const s = mod.source;
  const ws = path.join(work, 'wikisource');
  run('python3', [WIKISOURCE, 'build', s.id, '--work-dir', ws], log);
  const src = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'import', 'wikisource', 'data', 'sources.json'), 'utf8')).sources.find((x) => x.id === s.id);
  const out = path.join(work, 'modules', mod.language, `${mod.module_id}.db`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.copyFileSync(path.join(ws, 'out', src.lang, `book_${src.abbreviation}.db`), out);
  applyOverrides(work, mod, out, null, log);
  const reports = path.join(work, 'reports');
  fs.mkdirSync(reports, { recursive: true });
  const args = [LINKER, out, '--locale', s.reference_locale, '--report', path.join(reports, `${mod.module_id}.links.json`)];
  if (s.reference_numbering === 'synodal') {
    const cfg = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));
    args.push('--numbering', 'synodal', '--table', path.join(BIBLE_REPO, cfg.app_tables.synodal));
  }
  run(process.execPath, args, log);
  const rep = JSON.parse(fs.readFileSync(path.join(ws, 'reports', `${src.abbreviation}.json`), 'utf8'));
  return { out, source_sha256: rep.revisions_sha256 };
}

/**
 * The Hindi IRV's own book introductions and footnotes (tools/import/hindi/irv-notes.py), from the USFM zip the
 * Bible module's second copy also uses; checked against the built IRV module, then linked like Door43 notes.
 */
function buildIrvNotes(work, mod, log) {
  const s = mod.source;
  const { file: zip, sha256 } = download(work, path.basename(s.url, '.zip'), s.url, s.sha256, log);
  const out = path.join(work, 'modules', mod.language, `${mod.module_id}.db`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const reports = path.join(work, 'reports');
  fs.mkdirSync(reports, { recursive: true });
  const bible = path.join(work, 'modules', mod.language, `${s.bible_module}.db`);
  if (!fs.existsSync(bible)) throw new Error(`${mod.module_id}: build ${s.bible_module} first`);
  run('python3', [IRV_NOTES, zip, out, '--uuid', mod.module_uuid, '--bible', bible, '--report', path.join(reports, `${mod.module_id}.build.json`)], log);
  applyOverrides(work, mod, out, null, log);
  const args = [LINKER, out, '--locale', s.reference_locale, '--report', path.join(reports, `${mod.module_id}.links.json`)];
  if (s.reference_locale_file) args.push('--locale-file', path.join(ROOT, s.reference_locale_file));
  run(process.execPath, args, log);
  return { out, source_sha256: sha256 };
}

/** Second copies used by the spot checks (verify-module-report.js --second). */
function buildSecondCopy(work, mod, log) {
  const sc = mod.checks && mod.checks.second_copy;
  if (!sc) return null;
  if (sc.kind === 'sword') {
    const { file } = download(work, sc.module, sc.url, sc.sha256, log);
    const out = path.join(work, 'second', `${sc.module}.db`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    if (!fs.existsSync(out)) {
      run(SWORD2BIBLE, ['-i', file, '-o', out], log);
      if (sc.realign) realign(work, sc.module, out, sc.realign, log);
    }
    return out;
  }
  if (sc.kind === 'usfm') return download(work, path.basename(sc.url, '.zip'), sc.url, sc.sha256, log).file;
  if (sc.kind === 'gutenberg') return download(work, path.basename(sc.url, '.txt'), sc.url, sc.sha256, log).file;
  return null;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.work) {
    console.log('Usage: BIBLE_REPO=... node scripts/languages/build.js --work DIR [--only id,id] [--lang es] [--config wave1.json]');
    process.exit(args.help ? 0 : 2);
  }
  CONFIG = args.config;
  const cfg = JSON.parse(fs.readFileSync(args.config, 'utf8'));
  fs.mkdirSync(path.join(args.work, 'logs'), { recursive: true });
  for (const name of Object.keys(cfg.references || {})) reference(args.work, name, path.join(args.work, 'logs', 'references.log'));
  const manifest = [];
  let failed = 0;
  for (const mod of cfg.modules) {
    if (args.only && !args.only.has(mod.module_id)) continue;
    if (args.lang && mod.language !== args.lang) continue;
    const log = path.join(args.work, 'logs', `${mod.module_id}.build.log`);
    fs.writeFileSync(log, `build ${mod.module_id} ${new Date().toISOString()} BIBLE_REPO=${BIBLE_REPO}\n`);
    process.stdout.write(`${mod.module_id} ... `);
    try {
      const builders = { sword: buildSword, door43: buildDoor43, wikisource: buildWikisource, irv_notes: buildIrvNotes };
      const r = builders[mod.source.kind](args.work, mod, log);
      const second = buildSecondCopy(args.work, mod, log);
      manifest.push({ module_id: mod.module_id, language: mod.language, db: r.out, source_sha256: r.source_sha256, second_copy: second });
      console.log('ok');
    } catch (e) {
      failed++;
      console.log(`FAILED: ${e.message}`);
    }
  }
  const mf = path.join(args.work, 'build-manifest.json');
  const prev = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, 'utf8')) : [];
  const merged = prev.filter((p) => !manifest.some((m) => m.module_id === p.module_id)).concat(manifest);
  fs.writeFileSync(mf, JSON.stringify(merged, null, 1) + '\n');
  process.exit(failed ? 1 : 0);
}

main();
