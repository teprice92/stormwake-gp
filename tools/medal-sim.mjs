// Medal report: time trials without a browser, to set TIME_TARGETS in src/content/rules.js by.
//
//   node tools/medal-sim.mjs [--courses hoover-run,mango-bay] [--tries 120] [--seed 1] [--suggest] [--json file]
//
// Every course is driven alone under the game's own trial rules (calm, empty meter, pickups only), by four kinds of scripted driver in each of the
// ten stock boats:
//
//   casual   the Easy driver's habits: wanders, brakes early, boosts when it feels like it, no rocket start
//   regular  the frozen stand-in of balance-sim.mjs, which boosts whenever it can, no rocket start
//   skilled  clean racing line, rocket start, smart pickups, boosts on every straight, stays on the main course
//   best     the quickest of `--tries` runs with habits drawn at random (bends taken harder, hidden paths, other lines). It stands for a player who
//            has learned the course. Not a limit: a person can beat it
//
// All of them steer with the delay of a hand. Printed in seconds: median over the boats and the quickest boat, for the best driver each boat's
// own best run. Then the targets, and with how many of the ten boats each kind of driver wins gold, silver or better, and any medal.
// `--suggest`: also the targets by the rule in docs/V025-MEDALS-PERF.md, ready to paste.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { writeFileSync } from 'node:fs';
import { Track } from '../src/engine/track.js';
import { loadContent } from '../src/engine/content.js';
import { KINDS, drive, habits } from './medal-driver.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const tries = Number(opt('tries', 120)), first = Number(opt('seed', 1)), only = opt('courses', '')?.split(',').filter(Boolean);
const content = await loadContent(), { targets } = content.trial, courses = [...content.tracks, ...content.sprints].filter((d) => !only.length || only.includes(d.id));

if (!isMainThread) { parentPort.on('message', (job) => parentPort.postMessage(drive(content, { ...job, def: courses[job.course] }))); await new Promise(() => {}); }

const jobs = courses.flatMap((_, course) => content.boats.flatMap((_, boat) => [...Object.keys(KINDS).map((kind) => ({ course, boat, kind, seed: first }))]).concat(Array.from({ length: tries }, (_, i) => ({ course, boat: i % content.boats.length, kind: 'best', seed: first + i }))));
const crew = Array.from({ length: Math.max(1, Math.min(8, availableParallelism() - 1, jobs.length)) }, () => new Worker(new URL(import.meta.url), { argv: args }));
const out = await new Promise((done, fail) => {
  const res = []; let next = 0, left = jobs.length;
  for (const w of crew) { let mine; const more = () => { if (next < jobs.length) w.postMessage(jobs[(mine = next++)]); }; w.on('error', fail); w.on('message', (r) => { res[mine] = r; if (--left) more(); else done(res); }); more(); }
});
crew.forEach((w) => w.terminate());

const report = [], f = (v) => (Number.isFinite(v) ? v.toFixed(1) : '-').padStart(6);
console.log(`${'course'.padEnd(15)} metres   casual          regular         skilled         best                         targets        golds / silvers or better / any medal, of ${content.boats.length} boats`);
courses.forEach((def, c) => {
  const row = { id: def.id, metres: Math.round(new Track(def).length) }, T = targets[def.id] || null;
  for (const kind of [...Object.keys(KINDS), 'best']) {
    const r = jobs.map((j, i) => ({ ...j, ...out[i] })).filter((j) => j.course === c && j.kind === kind && j.time !== null).sort((a, b) => a.time - b.time), t = r.map((x) => x.time);
    if (kind === 'best') { const own = new Map(); for (const x of r) if (!own.has(x.boat)) own.set(x.boat, x); r.splice(0, r.length, ...own.values()); t.splice(0, t.length, ...r.map((x) => x.time)); }
    row[kind] = { quickest: t[0], median: (t[(t.length - 1) >> 1] + t[t.length >> 1]) / 2, slowest: t.at(-1), seed: r[0]?.seed, boat: content.boats[r[0]?.boat]?.id, home: t.length, respawns: r.reduce((a, x) => a + x.respawns, 0), ...(kind === 'best' ? { habits: r[0] && habits(r[0].seed) } : {}), medals: T && ['gold', 'silver', 'bronze'].map((m) => t.filter((x) => x <= T[m]).length) };
  }
  report.push(row); const two = (k) => `${f(row[k].median)} ${f(row[k].quickest)}  `, won = (k) => row[k].medals?.join('/') ?? '-';
  console.log(`${def.id.padEnd(15)} ${String(row.metres).padStart(6)} ${two('casual')}${two('regular')}${two('skilled')}${two('best')}${(row.best.boat || '').padEnd(13)}${(T ? `${T.gold}/${T.silver}/${T.bronze}` : 'none').padEnd(14)} casual ${won('casual')}  regular ${won('regular')}  skilled ${won('skilled')}  best ${won('best')}${['casual', 'regular', 'skilled'].some((k) => row[k].respawns || row[k].home < content.boats.length) ? `  (respawns ${['casual', 'regular', 'skilled'].map((k) => row[k].respawns).join('/')})` : ''}`);
});
if (opt('json')) writeFileSync(opt('json'), JSON.stringify(report, null, 1));
// Gold is what half the fleet can do when it is driven as well as this script knows how. Silver and bronze leave 10% and 35% more time.
if (args.includes('--suggest')) for (const r of report) { const gold = Math.round(r.best.median); console.log(`  '${r.id}': { gold: ${gold}, silver: ${Math.round(gold * 1.1)}, bronze: ${Math.round(gold * 1.35)} },`); }
