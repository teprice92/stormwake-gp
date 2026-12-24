// Balance report: races without a browser. No dependencies.
//
//   node tools/balance-sim.mjs [field|human|boost|all] [--rules arcade] [--seeds 3] [--root /path/to/another/checkout]
//
//   field  the AI on its own, every track, at each difficulty: finish times and spread
//   human  a stand-in player who drives the same way every time, against each difficulty: gap to the best AI
//   boost  pickups on the map, and how long a full meter lasts, timed by holding the button
//
// --root measures another version with the same script. Versions before 0.9 have no difficulty and give one row, "-".
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const mode = args[0] && !args[0].startsWith('--') ? args[0] : 'all';
const root = resolve(opt('root', new URL('..', import.meta.url).pathname)), load = (p) => import(pathToFileURL(`${root}/src/${p}`).href);
const [{ Track }, { Race }, { Driver }, { rng }, { TRACKS }, { BOATS }, { RULESETS }, gen] =
  await Promise.all(['engine/track.js', 'engine/race.js', 'engine/ai.js', 'engine/util.js', 'content/tracks.js', 'content/boats.js', 'content/rules.js', 'content/generate.js'].map(load));
const { LEVELS } = await load('engine/difficulty.js').catch(() => ({}));
const levels = LEVELS ? LEVELS.map((l) => l.id) : ['-'];
const rulesets = opt('rules', 'arcade') === 'all' ? RULESETS : RULESETS.filter((r) => r.id === opt('rules', 'arcade'));
const seeds = Number(opt('seeds', 3)), DT = 1 / 120, LIMIT = 1500;
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, f = (v, n = 1) => v.toFixed(n);

// The stand-in's habits, frozen at the v0.8 AI's, so that tuning the levels never changes the yardstick.
const PILOT = Object.freeze({ id: 'pilot', pace: [1, 0], hold: 0, line: 0, wander: 1, react: 0, slew: 16, boost: 0.55, smart: false, dare: 0, start: 0, restraint: 0, manners: 0, chase: 0, ease: 0, chaseUp: 0 });

function field(track, rules, level, seed) {
  const race = new Race({ track, rules: { ...rules, aiCount: 6 }, humans: [], pool: BOATS, seed, difficulty: level });
  let respawns = 0;
  while (race.finished < 6 && race.clock < LIMIT) { race.step(DT, []); for (const b of race.boats) { for (const e of b.events) if (e.type === 'respawn') respawns++; b.events.length = 0; } }
  const t = race.order.map((e) => e.finishTime).filter((x) => x !== null);
  return { times: t, done: t.length, respawns };
}

function human(track, rules, level, seed) {
  const def = BOATS[seed % BOATS.length];
  const race = new Race({ track, rules, humans: [def], pool: BOATS.filter((b) => b !== def), seed, difficulty: level });
  const me = race.humans[0], pilot = new Driver(rng(seed + 99), 1, PILOT), input = {};
  let lit = 0, fuel = 0, n = 0, took = 0, supply = 0;
  while ((me.finishTime === null || race.finished < 2) && race.clock < LIMIT) {
    const i = Object.assign(input, pilot.update(DT, me.boat, track, race.boats, race.pickups));
    if (!pilot.wantBoost && me.boat.boost > 0 && !i.brake) i.boost = i.throttle > 0.5 && Math.abs(i.steer) < 0.35 && !me.boat.plunge && !track.fallAt(me.boat.loc.s, 90, 0);   // it boosts whenever it can
    race.step(DT, [i]);
    if (race.clock > 0 && me.finishTime === null) { n++; lit += me.boat.boosting; fuel += me.boat.boost > 0; for (const e of me.boat.events) if (e.type === 'pickup') { took++; supply += race.pickups.worth(e) / me.boat.boostRules.drain; } }
    for (const b of race.boats) b.events.length = 0;
  }
  const ai = race.entries.filter((e) => e.player < 0), best = Math.min(...ai.map((e) => e.finishTime ?? Infinity));
  return { gap: best - me.finishTime, place: me.finishRank, time: me.finishTime, lit: lit / n, fuel: fuel / n, took: took / (me.finishTime / 60), supply: supply / (me.finishTime / 60) };
}

const shipped = TRACKS.map((d) => new Track(d)), made = [1, 2, 3, 4].map((s) => new Track(gen.generateTrack(s))), all = [...shipped, ...made];
const race = ([kind, t, r, level, seed]) => (kind === 'field' ? field : human)(all[t], RULESETS[r], level, seed);

// Every race is independent, so they are spread over the cores. The numbers don't depend on how many there are.
if (!isMainThread) { parentPort.on('message', (job) => parentPort.postMessage(race(job))); await new Promise(() => {}); }
const crew = Array.from({ length: Math.max(1, Math.min(8, availableParallelism() - 1)) }, () => new Worker(new URL(import.meta.url), { argv: args }));
const run = (jobs) => new Promise((done, fail) => {
  const out = []; let next = 0, left = jobs.length;
  for (const w of crew) {
    let mine; const more = () => { if (next < jobs.length) w.postMessage(jobs[(mine = next++)]); };
    w.removeAllListeners(); w.on('error', fail); w.on('message', (r) => { out[mine] = r; if (--left) more(); else done(out); }); more();
  }
});
const each = Array.from({ length: seeds }, (_, s) => s + 1);

for (const rules of rulesets) {
  const R = RULESETS.indexOf(rules);
  console.log(`\n## ${rules.name}`);
  if (mode === 'field' || mode === 'all') {
    console.log(`\nAI only, 6 boats, ${rules.laps} laps, ${seeds} seeds. Mean finish of the winner, the field and the last boat, seconds.`);
    const sum = {}, keys = all.flatMap((_, t) => levels.map((l) => [t, l])), res = await run(keys.flatMap(([t, l]) => each.map((s) => ['field', t, R, l, s])));
    keys.forEach(([t, level], i) => {
      const r = res.slice(i * seeds, (i + 1) * seeds), row = [mean(r.map((x) => x.times[0])), mean(r.map((x) => mean(x.times))), mean(r.map((x) => x.times.at(-1)))];
      (sum[level] ||= []).push(row);
      console.log(`${all[t].def.id.padEnd(18)} ${level.padEnd(7)} win ${f(row[0])}  field ${f(row[1])}  last ${f(row[2])}  finished ${r.reduce((a, x) => a + x.done, 0)}/${seeds * 6}  respawns ${r.reduce((a, x) => a + x.respawns, 0)}`);
    });
    for (const l of levels) { const c = [0, 1, 2].map((i) => f(mean(sum[l].map((x) => x[i])))); console.log(`ALL                ${l.padEnd(7)} win ${c[0]}  field ${c[1]}  last ${c[2]}`); }
  }
  if ((mode === 'human' || mode === 'all') && rules.aiCount) {
    console.log(`\nStand-in player against ${rules.aiCount} AI, shipped tracks, ${seeds} seeds. Gap: seconds ahead of the best AI (minus: behind).`);
    const per = shipped.length * seeds, res = await run(levels.flatMap((l) => shipped.flatMap((_, t) => each.map((s) => ['human', t, R, l, s]))));
    levels.forEach((level, i) => {
      const r = res.slice(i * per, (i + 1) * per), avg = (k) => mean(r.map((x) => x[k]));
      console.log(`${level.padEnd(7)} gap ${f(avg('gap'))}  wins ${r.filter((x) => x.place === 1).length}/${r.length}  mean place ${f(avg('place'))}  has boost ${f(100 * avg('fuel'), 0)}%  boosting ${f(100 * avg('lit'), 0)}%  pickups/min ${f(avg('took'))}, worth ${f(avg('supply'), 0)} s of boost/min`);
    });
  }
  if (mode === 'boost' || mode === 'all') {
    const counts = shipped.map((t) => new Race({ track: t, rules, humans: [], pool: BOATS }).pickups.list);
    const reds = counts.map((l) => l.filter((p) => p.tier === 'red').length);
    console.log(`\nPickups per track: ${counts.map((l, i) => `${shipped[i].def.id} ${l.length} (${reds[i]} red)`).join(', ')}. Mean ${f(mean(counts.map((l) => l.length)))}, ${f(mean(counts.map((l, i) => (1000 * l.length) / shipped[i].length)))} per km.`);
    // Hold the button on a full meter in a real race, on a track without pickups, and time it.
    const race = new Race({ track: shipped[0], rules: { ...rules, aiCount: 0 }, humans: [BOATS[0]], pool: BOATS, chaos: [] }); race.pickups.list.length = 0;
    const b = race.boats[0], pilot = new Driver(rng(1), 1, PILOT); let t = 0;
    while (race.clock < 0) race.step(DT, []);
    b.boost = 1;
    while (b.boost > 0) { race.step(DT, [{ ...pilot.update(DT, b, shipped[0], race.boats, race.pickups), boost: true, jump: false, reset: false }]); t += DT; }
    b.collect(race.pickups.worth({ tier: 'blue' })); let one = 0;
    while (b.boost > 0) { race.step(DT, [{ ...pilot.update(DT, b, shipped[0], race.boats, race.pickups), boost: true, jump: false, reset: false }]); one += DT; }
    console.log(`Full meter lasts ${f(t, 2)} s, one blue pickup ${f(one, 2)} s.`);
  }
}
for (const w of crew) w.terminate();
