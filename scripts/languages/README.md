# Language waves: build, verify and catalog non-English modules

Tooling for adding the official catalogs of a new content language (task 0245: wave 1 is Spanish, Portuguese, Simplified Chinese and Russian). It drives this repo's converters and checks every result with the Bible app's own code, loaded from a Bible checkout (`BIBLE_REPO`). Nothing here uploads or signs; the output is files on disk for Peter to sign (`scripts/yubikey-sign.py` in the app repo) and publish.

| file | what it does |
|---|---|
| `wave1.json` | The wave: languages (catalog name, starter pack, locale sample), modules (sha256-pinned source, uuid, description, checks), and the published English modules used as references. |
| `build.js` | Downloads and converts every module: `sword2bible` (with `--uuid` and `--source-repo`), the Synodal remap and its libsword cross-check, `realign-by-strongs.py`, `drop-verses.py` (source junk rows), `apply-module-overrides.py`; Door43 modules with `door43.py` (a language at a time, so tN/tQ/OBS link to its tW) and `link-references.js`; Wikisource books with `tools/import/wikisource/wikisource.py` (pinned revisions) and `link-references.js --numbering synodal` for Russian texts. Also fetches the second copies and the English references. |
| `link-references.js` | Turns Bible references written in a non-English dictionary, commentary or book into `scripture-link` anchors and `verse_link` rows, with the app's reference engine for that language; `--numbering synodal --table` maps Synodal-numbered references to KJV ids; lists what it could not resolve. |
| `verify-module.js` | One Markdown report per module: app validator and desktop install gate, coverage, verse alignment against the KJV, text sanity, spot checks against a second copy (SWORD, USFM, Gutenberg or the publisher's per-chapter web pages; 7 fixed + 13 seeded random verses, John 3:16 against the locale sample), Strong's, links, search smoke test with `ensureModuleKeywordIndexes`, round trip. Bibles get every check; dictionaries, commentaries, books and quizzes get format, coverage, text sanity, links and round trip. |
| `build-catalogs.js` | Unsigned `modules/<lang>/catalog.json` with its starter pack, gzip payloads, the `.biblepack` (the app's `scripts/build-module-pack.js`), and `index.json` listing every catalog, English included. |
| `verify-catalog.js` | One report per catalog plus `index.md`: `parseCatalogIndex`, the CatalogModule fields, checksums, sizes, format and content digests, licence fields, sample text, unique abbreviations and uuids across all catalogs, `parseStarterPacks`, and the `.biblepack` contents. |
| `lib/app.js` | Loads `@bible/core`, the desktop install gate (TypeScript, transpiled), better-sqlite3 and the app's TypeScript helpers from `BIBLE_REPO`. |

Converters touched for wave 1 (all in `tools/import/sword/`): `sword2bible --source-numbering`, `remap-versification.py` (Synodal → KJV with the app's `synodal-kjv.json`, and the libsword cross-check), `realign-by-strongs.py`, per-element glosses for Chinese in `common/sword_common.cpp`, and `apply-module-overrides.py` taking `module_uuid`/`language_code`.

## Rebuild

Round 2 (thread 03-me) added Door43 translationNotes/Questions/Open Bible Stories, the NVA and Open CCB Bibles and two Bunyan books from Wikisource; the steps are the same. Wikisource sources are pinned by revision id in `tools/import/wikisource/data/sources.json` (`wikisource.py pin <id>` re-pins after a deliberate update).

```bash
# 1. A Bible checkout with @bible/core built (read only; a git archive copy is fine)
git -C ~/Git/KeepThyHeart/bible archive feature/languages-wave1 | tar -x -C $W/bible-app
(cd $W/bible-app && pnpm install --frozen-lockfile && pnpm --filter @bible/core build)
export BIBLE_REPO=$W/bible-app

# 2. The converters
make -C tools/import/sword/common && make -C tools/import/sword/bible

# 3. Modules -> $W/build/modules/<lang>/<module_id>.db  (about 15 minutes)
node scripts/languages/build.js --work $W/build            # or --only bible_rst / --lang es

# 4. Verification reports -> $W/build/verify/<module_id>.md
node scripts/languages/verify-module.js --work $W/build

# 5. Catalogs, packs, index -> $W/build/catalog/ (modules with a FAIL report are left out)
node scripts/languages/build-catalogs.js --work $W/build
node scripts/languages/verify-catalog.js --work $W/build
```

`$W` is any scratch directory outside both repos. Downloads are sha256-pinned in `wave1.json`; a changed upstream file stops the build. Module uuids are fixed in `wave1.json` and `scripts/data/module-uuid-map.json`, so rebuilds keep the same identity.

## Local install check

The app's setup script refuses plain HTTP and looks for `index.json` beside the catalog URL it is given, so serve the whole tree (index at the root, as on the production host) over HTTPS with a throwaway certificate:

```bash
cp $W/build/reference/catalog-en.json $W/build/catalog/modules/en/catalog.json   # so index.json's English entry resolves
openssl req -x509 -newkey rsa:2048 -nodes -keyout $W/tls/key.pem -out $W/tls/cert.pem -days 2 \
  -subj /CN=localhost -addext subjectAltName=IP:127.0.0.1
python3 - $W/build/catalog <<'PY' &    # HTTPS static server on 127.0.0.1:8765
import http.server, ssl, sys, functools
h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=sys.argv[1])
s = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), h)
c = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); c.load_cert_chain('$W/tls/cert.pem', '$W/tls/key.pem')
s.socket = c.wrap_socket(s.socket, server_side=True); s.serve_forever()
PY
cd $W/bible-app && NODE_EXTRA_CA_CERTS=$W/tls/cert.pem node scripts/init/index.js --target=web \
  --data-dir=$W/install --modules-dir=$W/install/modules --catalog=https://127.0.0.1:8765/ \
  --select=RV1909,RV1865,TW-ES,OBS-ES,TN-ES,TQ-ES,ALMEIDA1911,BLIVRE,TW-PT,NVA,TN-PT,TQ-PT,OBS-PT,RST,TW-RU,TN-RU,TQ-RU,OBS-RU,PILGRIM-RU,HOLYWAR-RU,CUV-S,OBS-ZH,OCCB-S --yes
```

It reports the index and every catalog as UNSIGNED (expected until Peter signs them), downloads each payload, checks its checksum, registers it in `main.db` and builds its keyword index. Round 2 (2026-12-04): all 23 modules registered.

## Adding a language

Add the language and its modules to a new `waveN.json` (or extend `wave1.json`), with a licence dossier entry for every source first. Generate each `module_uuid` once (`uuidgen`) and record it in `scripts/data/module-uuid-map.json`. Pick `checks.searches` that a reader of that language would type, and a second copy from a different repository or a scan for the spot checks.
