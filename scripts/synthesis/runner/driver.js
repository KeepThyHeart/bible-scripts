'use strict';
// Round 6 driver (task 0260): one `claude -p` call per chapter part. Not part of the repo.
//   node driver.js batch [prefix]   -> batches/<prefix>CC[a-z].in.txt for pending entries, marks them batched
//   node driver.js run [conc]       -> per part: translate, repair validator failures with edits, Opus spot check with edits
//   node driver.js post             -> after `synth.js ingest`: tag patched entries' method, send unfixed Opus flags back to pending
//   node driver.js run 1 review-only <part>...   /   node driver.js run 1 repair-only <part>...
// Env: MODEL, EFFORT, REVIEW=0, REVIEW_N, REPAIR=0, REPAIR_MODEL, REPAIR_EFFORT, RUN_CWD, STOP_AT_USAGE, MAX_ENTRIES, MAX_ATTEMPTS
const fs = require('fs'); const path = require('path'); const { spawn, execFileSync } = require('child_process');
const { DatabaseSync } = require('node:sqlite');
const LEDGER = process.env.LEDGER || path.resolve(__dirname, '../v2/ledgers/hi.db'); const DIR = process.env.BATCH_DIR || path.join(__dirname, 'batches');
const MODEL = process.env.MODEL || 'claude-sonnet-5-5'; const EFFORT = process.env.EFFORT || 'medium';
const REPAIR_MODEL = process.env.REPAIR_MODEL || 'claude-sonnet-5-5'; const REPAIR_EFFORT = process.env.REPAIR_EFFORT || 'low';
const REVIEW_MODEL = 'claude-opus-5-5';
const MAX = +process.env.MAX_ENTRIES || 14;
const WT = process.env.HOME + '/Documents/Tasks-worktrees/bible-scripts/0260-synthesis-translation/scripts/synthesis/';
const cmd = process.argv[2];
const P = (name, ext) => path.join(DIR, name + ext);
const log = (file, rec) => fs.appendFileSync(path.join(process.env.LOG_DIR || __dirname, file), JSON.stringify(rec) + '\n');

// Same parsing as synth.js parseOut (ingest), so a rewritten out.txt ingests identically.
function parseOut(text) {
  const out = new Map(); const marks = [...text.matchAll(/^@@@ ENTRY (\d+) @@@\n/gm)];
  marks.forEach((m, i) => {
    let body = text.slice(m.index + m[0].length, i + 1 < marks.length ? marks[i + 1].index : text.length).replace(/\n+$/, '');
    const t = body.indexOf('@@@ TEXT @@@\n'); if (body.startsWith('@@@ VERSE') && t >= 0) body = body.slice(t + 13);
    out.set(+m[1], body);
  });
  return out;
}
const writeOut = (name, map) => fs.writeFileSync(P(name, '.out.txt'), [...map].map(([id, b]) => `@@@ ENTRY ${id} @@@\n${b}\n`).join(''));
// Apply {old,new,count} edits; null unless every `old` occurs exactly `count` times (in sequence).
function applyEdits(text, edits) {
  if (!Array.isArray(edits) || !edits.length) return null;
  for (const e of edits) {
    if (!e || typeof e.old !== 'string' || !e.old || typeof e.new !== 'string') return null;
    const n = text.split(e.old).length - 1;
    if (n === 0 || n !== (+e.count || 1)) return null;
    text = text.split(e.old).join(e.new);
  }
  return text;
}
const jsonLines = (t) => String(t || '').split('\n').map((l) => { try { return JSON.parse(l.trim().replace(/^```\w*|```$/g, '')); } catch { return null; } }).filter((o) => o && o.id);

if (cmd === 'batch') {
  const db = new DatabaseSync(LEDGER);
  const rows = db.prepare("SELECT entry_id, verse_id_start v, verse_text, source_encoded, attempts, error FROM entry WHERE status='pending' AND attempts<" + (+process.env.MAX_ATTEMPTS || 3) + ' ORDER BY entry_id').all();
  const byCh = new Map();
  for (const r of rows) { const k = `${Math.floor(r.v / 1e6)}_${Math.floor(r.v / 1e3) % 1000}`; if (!byCh.has(k)) byCh.set(k, []); byCh.get(k).push(r); }
  const mark = db.prepare("UPDATE entry SET status='batched', batch=? WHERE entry_id=?");
  const pre = process.argv[3] || 'c';
  for (const [k, list] of byCh) {
    const parts = Math.ceil(list.length / MAX); const per = Math.ceil(list.length / parts);
    for (let p = 0; p < parts; p++) {
      let name = `${pre}${k}${String.fromCharCode(97 + p)}`;
      let i = 2; while (fs.existsSync(P(name, '.in.txt'))) name = `${pre}${k}${String.fromCharCode(97 + p)}${i++}`;
      const cur = list.slice(p * per, (p + 1) * per);
      fs.writeFileSync(P(name, '.in.txt'), cur.map((r) => `@@@ ENTRY ${r.entry_id} @@@\n@@@ VERSE (default Bible; quote headings from this text only) @@@\n${r.verse_text}\n${r.error ? `@@@ FIX @@@ ${r.error}\n` : ''}@@@ TEXT @@@\n${r.source_encoded}\n`).join(''));
      for (const r of cur) mark.run(name, r.entry_id);
      console.log(name, cur.length);
    }
  }
} else if (cmd === 'post') {
  // Run after `synth.js ingest`. Reads batches/*.fix.json once each (marks them posted).
  const db = new DatabaseSync(LEDGER);
  const tag = db.prepare("UPDATE entry SET method = COALESCE(method,'') || ? WHERE entry_id=? AND status='done' AND instr(COALESCE(method,''), ?) = 0");
  const back = db.prepare("UPDATE entry SET status='pending', batch=NULL, attempts=attempts+1, error=? WHERE entry_id=? AND status='done'");
  let tagged = 0; let sent = 0;
  for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.fix.json'))) {
    const j = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); if (j.posted) continue;
    for (const id of j.repaired || []) tagged += Number(tag.run(' + repair edit', id, 'repair edit').changes);
    for (const id of j.opus_edited || []) tagged += Number(tag.run(' + opus edit', id, 'opus edit').changes);
    for (const [id, note] of Object.entries(j.opus_fallback || {})) sent += Number(back.run(`Opus check: ${note}`.slice(0, 500), +id).changes);
    j.posted = new Date().toISOString(); fs.writeFileSync(path.join(DIR, f), JSON.stringify(j, null, 1));
  }
  console.log(`post: ${tagged} entries tagged as patched, ${sent} Opus flags sent back to pending`);
} else if (cmd === 'run') {
  const conc = +process.argv[3] || 3;
  const claude = (model, effort, sys, input, extraEnv = {}) => new Promise((res) => {
    const p = spawn('claude', ['-p', '--model', model, '--effort', effort, '--tools', '', '--setting-sources', '', '--no-session-persistence', '--output-format', 'json', '--system-prompt-file', sys],
      { cwd: process.env.RUN_CWD || '/tmp', env: { ...process.env, ...extraEnv }, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = ''; let err = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d)); p.stdin.end(input);
    p.on('close', (code) => { let j = null; try { j = JSON.parse(out); } catch { /* */ } res({ j, code, err: (err || out).slice(0, 400) }); });
  });
  const coding = require(WT + 'coding'); const loc = require(WT + 'localise').localiser(require(WT + 'module-meta').LANGS.hi.code);
  const rows = (ids) => { const d = new DatabaseSync(LEDGER, { readOnly: true }); const g = d.prepare('SELECT entry_id, verse_text, source_encoded, token_map FROM entry WHERE entry_id=?'); const m = new Map(ids.map((id) => [id, g.get(id)])); d.close(); return m; };
  const fixFile = (name) => { const f = P(name, '.fix.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { repaired: [], opus_edited: [], opus_fallback: {} }; };
  const saveFix = (name, j) => fs.writeFileSync(P(name, '.fix.json'), JSON.stringify(j, null, 1));
  const validate = (r, o) => coding.validateTranslation(r.source_encoded, o, 'hi', { verseText: r.verse_text || undefined });

  // 1. Validator failures: one cheap call returns replacement edits; unfixed ones fail at ingest and are re-run as before.
  async function repair(name) {
    if (process.env.REPAIR === '0') return;
    const out = parseOut(fs.readFileSync(P(name, '.out.txt'), 'utf8')); const db = rows([...out.keys()]);
    const bad = [...out].map(([id, o]) => ({ id, o, r: db.get(id) })).filter((x) => x.r).map((x) => ({ ...x, problems: validate(x.r, x.o) })).filter((x) => x.problems.length);
    if (!bad.length) return;
    const pack = bad.map((x) => `=== ENTRY ${x.id} ===\n--- PROBLEMS ---\n${x.problems.join('\n')}\n--- VERSE ---\n${x.r.verse_text || ''}\n--- SOURCE ---\n${x.r.source_encoded}\n--- HINDI ---\n${x.o}\n`).join('\n');
    const { j } = await claude(REPAIR_MODEL, REPAIR_EFFORT, path.join(__dirname, 'repair.md'), pack);
    const fixed = []; const left = {};
    const answers = new Map(jsonLines(j && j.result).map((a) => [+a.id, a]));
    for (const x of bad) {
      const t = applyEdits(x.o, (answers.get(x.id) || {}).edits);
      const p = t === null ? ['edits did not apply'] : validate(x.r, t);
      if (!p.length) { out.set(x.id, t); fixed.push(x.id); } else left[x.id] = `${x.problems.join(' | ')} => ${p.join(' | ')}`;
    }
    if (fixed.length) { writeOut(name, out); const fx = fixFile(name); fx.repaired = [...new Set([...fx.repaired, ...fixed])]; saveFix(name, fx); }
    log('repairs.jsonl', { batch: name, ids: bad.map((x) => x.id), fixed, left, model: REPAIR_MODEL, effort: REPAIR_EFFORT, usage: j && j.usage, cost: j && j.total_cost_usd, at: new Date().toISOString() });
    console.log(name, `repair ${fixed.length}/${bad.length}`);
  }

  // 2. Opus spot check on decoded text; its edits (Hindi wording only) are applied to the encoded output.
  async function review(name) {
    const out = parseOut(fs.readFileSync(P(name, '.out.txt'), 'utf8')); const db = rows([...out.keys()]);
    const ids = [...out.keys()].filter((id) => db.get(id)).sort(() => Math.random() - 0.5).slice(0, +process.env.REVIEW_N || 2);
    if (process.env.REVIEW_IDS) ids.splice(0, ids.length, ...process.env.REVIEW_IDS.split(',').map(Number).filter((id) => out.has(id)));
    const pack = ids.map((id) => { const r = db.get(id); const map = JSON.parse(r.token_map); let hi; try { hi = coding.decodeEntry(out.get(id), map, undefined, loc); } catch { hi = out.get(id); } return `=== ENTRY ${id} ===\n--- VERSE (Hindi default Bible) ---\n${r.verse_text || ''}\n--- ENGLISH ---\n${coding.decodeEntry(r.source_encoded, map)}\n--- HINDI (references and names restored) ---\n${hi}\n`; }).join('\n');
    const { j } = await claude(REVIEW_MODEL, 'medium', path.join(__dirname, 'review.md'), pack);
    const raw = j && typeof j.result === 'string' ? j.result.trim() : 'REVIEW FAILED';
    const answers = new Map(jsonLines(raw).map((a) => [+a.id, a]));
    const fx = fixFile(name); const verdict = []; let changed = false;
    for (const id of ids) {
      const a = answers.get(id);
      if (!a) { verdict.push(`ENTRY ${id}: UNCHECKED`); continue; }
      if (a.ok) { verdict.push(`ENTRY ${id}: OK`); continue; }
      const t = applyEdits(out.get(id), a.edits);
      if (t !== null && !validate(db.get(id), t).length) { out.set(id, t); changed = true; fx.opus_edited.push(id); verdict.push(`ENTRY ${id}: ERROR ${a.error} [fixed by edit]`); } else { fx.opus_fallback[id] = `${a.error}${a.edits && a.edits.length ? `; fix: ${a.edits.map((e) => `"${e.old}" -> "${e.new}"`).join('; ')}` : ''}`; verdict.push(`ENTRY ${id}: ERROR ${a.error} [re-run]`); }
    }
    if (changed) writeOut(name, out);
    if (Object.keys(fx.opus_fallback).length || fx.opus_edited.length) saveFix(name, fx);
    fs.writeFileSync(P(name, '.rev.txt'), raw + '\n');
    log('reviews.jsonl', { batch: name, ids, model: REVIEW_MODEL, effort: 'medium', usage: j && j.usage, cost: j && j.total_cost_usd, verdict: verdict.join('\n'), at: new Date().toISOString() });
  }

  async function one(name) {
    const t0 = Date.now(); const input = fs.readFileSync(P(name, '.in.txt'));
    const { j, code, err } = await claude(MODEL, EFFORT, path.join(__dirname, 'system.md'), input, { CLAUDE_CODE_MAX_OUTPUT_TOKENS: '64000' });
    const rec = { batch: name, model: MODEL, effort: EFFORT, code, ms: Date.now() - t0, at: new Date().toISOString(), entries: (String(input).match(/^@@@ ENTRY /gm) || []).length };
    if (j) { rec.usage = j.usage; rec.cost = j.total_cost_usd; rec.models = j.modelUsage ? Object.keys(j.modelUsage) : undefined; rec.is_error = j.is_error; rec.stop = j.stop_reason; }
    if (j && !j.is_error && typeof j.result === 'string') fs.writeFileSync(P(name, '.out.txt'), j.result.replace(/^```\w*\n|\n```\s*$/g, '')); else rec.error = err;
    log('runs.jsonl', rec);
    if (!rec.error) { await repair(name); if (process.env.REVIEW !== '0') await review(name); }
    console.log(name, code, rec.error ? 'ERR' : 'ok', rec.usage ? `${rec.usage.input_tokens}+${rec.usage.cache_read_input_tokens || 0}/${rec.usage.output_tokens}` : '', rec.cost || '');
  }

  const only = process.argv[4];
  if (only === 'review-only' || only === 'repair-only') { (async () => { for (const n of process.argv.slice(5)) await (only === 'review-only' ? review(n) : repair(n)); })(); return; }
  const todo = fs.readdirSync(DIR).filter((f) => f.endsWith('.in.txt')).map((f) => f.slice(0, -7)).filter((n) => !fs.existsSync(P(n, '.out.txt')) && (!process.env.PART_FILTER || new RegExp(process.env.PART_FILTER).test(n))).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  (async () => {
    const q = [...todo]; let stopAt = +process.env.STOP_AT_USAGE || 0; // stop launching new parts once the 5-hour session usage reaches this %
    // Usage endpoint can rate-limit (429): read at most every 2 min, else estimate from the last good reading
    // (+PCT_PER_PART session %, +WEEKLY_PER_PART weekly % per finished part); stop after 10 min with no reading at all.
    // Weekly (7-day) cap. STOP_AT_WEEKLY=N for a fixed %, or "auto": spread the week evenly over its working days
    // (Mon-Fri whose noon falls inside the window); cap = 100 * working days so far (today included) / working days in window.
    const weeklyAuto = (resetsAt, now = new Date()) => {
      const end = new Date(resetsAt); const start = new Date(end - 7 * 864e5); let total = 0; let sofar = 0;
      for (let d = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 12); d <= end; d.setDate(d.getDate() + 1)) {
        if (d < start || d.getDay() === 0 || d.getDay() === 6) continue;
        total++; if (d.toDateString() === now.toDateString() || d < now) sofar++;
      }
      return total ? Math.round(1000 * Math.max(sofar, 1) / total) / 10 : 100; // before the first working day of a new week, use day 1's cap (never 0 = no cap)
    };
    const WK = process.env.STOP_AT_WEEKLY || 'auto'; // default: working-day weekly cap always on; 'off' only when the user explicitly overrides it
    let autoW = WK === 'auto'; let stopW = autoW || WK === 'off' ? 0 : +WK || 0;
    if (process.argv[4] === 'weekly-cap') { console.log(weeklyAuto(process.argv[5], process.argv[6] ? new Date(process.argv[6]) : new Date())); return; }
    let last = NaN; let lastW = NaN; let lastOk = Date.now(); let lastTry = 0; let doneSince = 0;
    let PPP = +process.env.PCT_PER_PART || 1; let WPP = +process.env.WEEKLY_PER_PART || 0.15; let M = process.env.RAMP_MARGIN === undefined ? 1 : +process.env.RAMP_MARGIN; let maxWorkers = Infinity;
    // Live limits: LIMITS_FILE (default limits.json next to driver.js) is re-read before every new part and overrides the env.
    // Keys (all optional): session (%), weekly ("auto" | "off" | %), pct_per_part, weekly_per_part, ramp_margin, workers (lower only).
    const LF = process.env.LIMITS_FILE || path.join(__dirname, 'limits.json'); let lfSeen = '';
    const applyLimits = () => {
      let t = ''; try { t = fs.readFileSync(LF, 'utf8'); } catch { return; }
      if (t === lfSeen) return; lfSeen = t; let L; try { L = JSON.parse(t); } catch { console.log(`limits file unreadable, keeping current limits`); return; }
      if (L.session !== undefined) stopAt = +L.session || 0;
      if (L.weekly !== undefined) { if (L.weekly === 'auto') { if (!autoW) { autoW = true; stopW = 0; lastTry = 0; } } else { autoW = false; stopW = L.weekly === 'off' ? 0 : +L.weekly || 0; } }
      if (L.pct_per_part !== undefined) PPP = +L.pct_per_part; if (L.weekly_per_part !== undefined) WPP = +L.weekly_per_part;
      if (L.ramp_margin !== undefined) M = +L.ramp_margin; if (L.workers !== undefined) maxWorkers = +L.workers || Infinity;
      console.log(`limits: session ${stopAt || '-'}%, weekly ${autoW ? 'auto' : stopW || 'off'}, ${PPP}%/part, ${WPP}%/part weekly, margin ${M}, workers ${maxWorkers}`);
    };
    const est = () => ({ s: last + doneSince * PPP, w: Number.isNaN(lastW) ? 0 : lastW + doneSince * WPP });
    const usage = () => {
      if (last === Infinity || (Date.now() - lastTry < 120e3 && !Number.isNaN(last))) return est();
      lastTry = Date.now();
      try {
        const j = JSON.parse(execFileSync('php', [process.env.HOME + '/Git/scripts/bin/claude/session-usage.php', '--all', '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
        const u = +j.five_hour.utilization_precise; const w = +j.seven_day.utilization_precise;
        if (!Number.isNaN(u)) {
          if (u < last - 5) { console.log(`session window reset (${last}% -> ${u}%)`); last = Infinity; lastOk = Date.now(); return est(); }
          last = u; if (!Number.isNaN(w)) lastW = w; if (autoW && j.seven_day.resets_at) stopW = weeklyAuto(j.seven_day.resets_at); lastOk = Date.now(); doneSince = 0;
        }
      } catch { /* keep last */ }
      if (!Number.isNaN(last)) return est();
      return Date.now() - lastOk > 600e3 ? { s: Infinity, w: Infinity } : { s: 0, w: 0 };
    };
    let stopped = false;
    const next = (wi) => {
      applyLimits();
      if (stopped || !q.length) return null;
      if (wi >= maxWorkers) { console.log(`worker ${wi} exits (workers limit ${maxWorkers})`); return null; }
      if (stopAt || stopW || autoW) {
        if (autoW && !stopW) usage(); // first reading sets the auto cap
        const { s, w } = usage(); const f = (x) => (x === Infinity ? 'unknown' : Math.round(x * 10) / 10 + '%');
        if ((stopAt && !(s < stopAt)) || (stopW && !(w < stopW))) { stopped = true; console.log(`stopping: session ${f(s)} (limit ${stopAt || '-'}%), weekly ${f(w)} (limit ${stopW || '-'}%)`); return null; }
        // ramp down: count parts in flight as already spent; near the limit run fewer at once, then one at a time
        const P = PPP, PW = WPP; // M: extra parts of headroom before going down to one worker
        const room = (lim, x, p) => !lim || x + (inflight + 1 + M) * p <= lim || (inflight === 0 && x + p <= lim);
        if (!room(stopAt, s, P) || !room(stopW, w, PW)) {
          if (inflight === 0) { stopped = true; console.log(`stopping (last single part would pass the limit): session ${f(s)} (limit ${stopAt || '-'}%), weekly ${f(w)} (limit ${stopW || '-'}%)`); }
          else console.log(`ramp down: ${inflight} in flight, session ${f(s)}, weekly ${f(w)}; this worker exits`);
          return null;
        }
      }
      return q.shift();
    };
    let inflight = 0;
    await Promise.all(Array.from({ length: conc }, async (_, wi) => { let n; while ((n = next(wi))) { inflight++; try { await one(n); } finally { inflight--; doneSince++; } } }));
    console.log('all done', todo.length);
  })();
}
