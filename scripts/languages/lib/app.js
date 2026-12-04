'use strict';

/**
 * The Bible app's own code, loaded from a Bible checkout (BIBLE_REPO), so the
 * language tooling checks modules and catalogs with the app's validators,
 * index builder, search, reference engine and starter-pack parser instead of
 * copies of them.
 *
 * Needs `pnpm install` and `pnpm --filter @bible/core build` in that checkout.
 * The checkout is only read; nothing is written into it.
 */

const fs = require('fs');
const path = require('path');
const Module = require('module');
const { BIBLE_REPO } = require('../../lib/paths');

function fail(message) {
  const err = new Error(`${message}\n(BIBLE_REPO = ${BIBLE_REPO}; run pnpm install and pnpm --filter @bible/core build there)`);
  err.code = 'APP_CHECKOUT';
  throw err;
}

let core;
/** `@bible/core` as built in the checkout. */
function appCore() {
  if (!core) {
    const dist = path.join(BIBLE_REPO, 'packages', 'core', 'dist', 'index.js');
    if (!fs.existsSync(dist)) fail(`@bible/core is not built: ${dist} is missing`);
    core = require(dist);
  }
  return core;
}

/** `better-sqlite3`, as installed for @bible/core (system Node build). */
function Database() {
  const resolved = require.resolve('better-sqlite3', { paths: [path.join(BIBLE_REPO, 'packages', 'core')] });
  return require(resolved);
}

/** The ISql surface core reads databases through, over one better-sqlite3 connection. */
function wrapSql(db, filePath) {
  const bind = (params) => (params === undefined ? [] : Array.isArray(params) ? params : [params]);
  return {
    exec: (sql) => db.exec(sql),
    queryOne: (sql, params) => db.prepare(sql).get(...bind(params)),
    queryAll: (sql, params) => db.prepare(sql).all(...bind(params)),
    execute: (sql, params) => {
      const r = db.prepare(sql).run(...bind(params));
      return { changes: r.changes, lastInsertRowId: Number(r.lastInsertRowid) };
    },
    transaction: (fn) => db.transaction(fn)(),
    close: () => db.close(),
    isOpen: () => db.open,
    getDatabasePath: () => filePath,
  };
}

function openSql(filePath, options = { readonly: true, fileMustExist: true }) {
  const D = Database();
  return wrapSql(new D(filePath, options), filePath);
}

/**
 * Load one of the app's TypeScript source files that has no build output of
 * its own (the desktop install gate lives in apps/desktop/electron), by
 * transpiling it with the checkout's TypeScript. `aliases` maps module ids the
 * file requires to replacements (the Electron SQLite build -> better-sqlite3).
 */
function loadAppTs(relPath, aliases = {}) {
  const ts = require(require.resolve('typescript', { paths: [BIBLE_REPO] }));
  const file = path.join(BIBLE_REPO, relPath);
  if (!fs.existsSync(file)) fail(`${relPath} not found`);
  const out = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    fileName: file,
  });
  const m = new Module(file, module);
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file));
  const baseRequire = Module.createRequire(file);
  m.require = (id) => {
    if (id === '@bible/core') return appCore();
    if (aliases[id]) return aliases[id]();
    return baseRequire(id);
  };
  m._compile(out.outputText, file);
  return m.exports;
}

let installGate;
/** The desktop app's install-time conformance gate (moduleInstallValidation.ts). */
function desktopInstallGate() {
  if (!installGate) {
    installGate = loadAppTs('apps/desktop/electron/services/moduleInstallValidation.ts', {
      'better-sqlite3-multiple-ciphers': Database,
    });
  }
  return installGate;
}

/** VERSE_COUNTS as the Map the install gate takes. */
function canonMap() {
  const counts = appCore().VERSE_COUNTS;
  return new Map(Object.entries(counts).map(([b, v]) => [Number(b), [...v]]));
}

/**
 * Which app revision was used: BIBLE_REPO_REV, else a `.bible-revision` file in
 * the checkout (for a `git archive` copy, which has no .git), else
 * `git rev-parse HEAD` there.
 */
function appRevision() {
  if (process.env.BIBLE_REPO_REV) return process.env.BIBLE_REPO_REV;
  try {
    return fs.readFileSync(path.join(BIBLE_REPO, '.bible-revision'), 'utf8').trim();
  } catch { /* not an archive copy */ }
  try {
    return require('child_process')
      .execFileSync('git', ['-C', BIBLE_REPO, 'rev-parse', 'HEAD'], { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString().trim();
  } catch {
    return null;
  }
}

/**
 * A read-only IBibleBookRepository over this repo's KJV versification data,
 * for BibleSearchService (which only reads book names and chapter info). The
 * app reads the same data from main.db; no main.db is needed here.
 */
function bookRepository() {
  const kjv = require('../../data/kjv-versification.json');
  const books = kjv.books.map((b) => ({
    id: b.book_number, book_id: b.book_number, book_number: b.book_number, name: b.name,
    abbreviation: b.abbreviation, testament: b.testament, book_group: b.book_group,
    chapter_count: b.verse_counts.length, verse_count: b.verse_counts.reduce((x, y) => x + y, 0),
  }));
  const byNumber = new Map(books.map((b) => [b.book_number, b]));
  const chapters = (n) => (kjv.books[n - 1]?.verse_counts ?? []).map((verses, i) => ({
    book_id: n, book_number: n, chapter: i + 1, chapter_number: i + 1, verse_count: verses,
  }));
  return {
    getById: (id) => byNumber.get(id),
    getByBookNumber: (n) => byNumber.get(n),
    getByName: (name) => books.find((b) => b.name === name),
    getAll: () => books,
    getByTestament: (t) => books.filter((b) => b.testament === t),
    getByBookGroup: (g) => books.filter((b) => b.book_group === g),
    getTotalVerseCount: () => kjv.totals.verses,
    search: () => [],
    getChapterInfo: (n, c) => chapters(n)[c - 1],
    getBookChapterInfo: (n) => chapters(n),
    getChapterInfoByBookNumber: (n) => chapters(n),
    create: () => { throw new Error('read-only'); },
    update: () => { throw new Error('read-only'); },
    delete: () => false,
  };
}

module.exports = {
  bookRepository, BIBLE_REPO, appCore, Database, wrapSql, openSql, loadAppTs, desktopInstallGate, canonMap, appRevision };
