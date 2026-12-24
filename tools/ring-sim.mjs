// Ring Master report: races without a browser. No dependencies.
//
//   node tools/ring-sim.mjs [layout|field|player|all] [--seeds 2]
//
//   layout  rings per track: raised, past a ramp, on hidden paths, the gaps, and anything solid standing in an opening
//   field   six AI boats at each difficulty: rings taken, points, finish times
//   player  stand-in players against the ruleset's own field: careful ones who slow down for rings, and fast ones who don't
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { Track } from '../src/engine/track.js';
import { Race } from '../src/engine/race.js';
import { Driver } from '../src/engine/ai.js';
import { ringMode } from '../src/engine/rings.js';
import { configureWaves } from '../src/engine/waves.js';
import { LEVELS } from '../src/engine/difficulty.js';
import { rng } from '../src/engine/util.js';
import { TRACKS } from '../src/content/tracks.js';
import { BOATS } from '../src/content/boats.js';
import { RULESETS } from '../src/content/rules.js';
import { generateTrack } from '../src/content/generate.js';

const args = process.argv.slice(2), i = args.indexOf('--seeds'), seeds = i < 0 ? 2 : Number(args[i + 1]), mode = args[0] && args[0][0] !== '-' ? args[0] : 'all';
const RULES = RULESETS.find(ringMode), DT = 1 / 120, LIMIT = 900;
const tracks = [...TRACKS, ...[1, 2, 3, 4].map((s) => generateTrack(s))].map((d) => new Track(d));
// The browser's World does this. Without it the water is flat and the ramps hang at the wrong height.
const water = (t) => configureWaves(t.def.theme.waveAmp, t.def.theme.waveSpeed, t.levelField());
const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), f = (v, n = 0) => v.toFixed(n);

// Habits frozen here, so tuning the levels never moves the yardstick. `slow`: share of full throttle speed.
const base = { id: 'pilot', pace: [1, 0], hold: 0, line: 0, wander: 0.5, react: 0, slew: 16, boost: 0.7, smart: true, dare: 0, start: 0, restraint: 0, manners: 0, chase: 0, ease: 0, chaseUp: 0 };
const PILOTS = {
  sharp: { ...base, ring: { go: 1, aim: 0.3, hop: 0.95, path: 1 } },              // knows the course, rarely misses
  casual: { ...base, ring: { go: 0.85, aim: 0.95, hop: 0.55, path: 0.4 } },
  racer: { ...base, boost: 1, ring: { go: 0, aim: 0, hop: 0, path: 0 } },         // ignores the rings
  crawler: { ...base, boost: 0.3, ring: { go: 1, aim: 0.05, hop: 1, path: 0 }, slow: 0.62 },     // creeps through the middle of every one
};

function run([t, level, seed, who]) {
  const track = tracks[t]; water(track); const def = BOATS[seed % BOATS.length], pilot = who && new Driver(rng(seed + 99), 1, PILOTS[who]);
  const race = new Race({ track, rules: who ? RULES : { ...RULES, aiCount: 6 }, humans: who ? [def] : [], pool: BOATS.filter((b) => b !== def), seed, difficulty: level });
  const me = race.humans[0], high = [0, 0], low = [0, 0], side = [0, 0]; let respawns = 0;
  while (!race.settled && race.clock < LIMIT) {
    const inp = me && { ...pilot.update(DT, me.boat, track, race.boats, race.pickups, undefined, race.rings.goal(me)) };
    if (inp && PILOTS[who].slow && me.boat.speed > me.boat.vmax * PILOTS[who].slow) { inp.throttle = 0; inp.boost = false; }
    race.step(DT, [inp]);
    for (const e of race.entries) { for (const v of e.boat.events) {
      if (v.type === 'respawn') respawns++;
      if ((v.type === 'ring' || v.type === 'ringMiss') && (!me || e === me)) { const c = v.hidden ? side : v.raised ? high : low; c[1]++; if (v.type === 'ring') c[0]++; }
    } e.boat.events.length = 0; }
  }
  const row = (e) => ({ points: e.ring.points, hit: e.ring.hit, met: e.ring.next, clean: e.ring.centred, best: e.ring.best, place: e.place, line: e.finishRank, time: e.finishTime ?? LIMIT });
  return { done: race.finished, of: race.entries.length, respawns, high, low, side, all: race.entries.map(row), me: me && row(me), top: Math.max(...race.entries.filter((e) => e !== me).map((e) => e.ring.points)) };
}

if (!isMainThread) parentPort.on('message', (job) => parentPort.postMessage(run(job)));
else {
  const crew = [], pool = (jobs) => new Promise((ok, fail) => {
    while (crew.length < Math.max(1, Math.min(8, availableParallelism() - 1))) crew.push(new Worker(new URL(import.meta.url), { argv: args }));
    const out = []; let next = 0, left = jobs.length;
    for (const w of crew) { let mine; const more = () => { if (next < jobs.length) w.postMessage(jobs[(mine = next++)]); }; w.removeAllListeners(); w.on('error', fail); w.on('message', (r) => { out[mine] = r; if (--left) more(); else ok(out); }); more(); }
  });
  const share = (r, k) => { const a = r.reduce((x, y) => x + y[k][0], 0), b = r.reduce((x, y) => x + y[k][1], 0); return b ? `${f((100 * a) / b)}%` : '-'; };
  if (mode === 'layout' || mode === 'all') for (const t of tracks) {
    const race = new Race({ track: t, rules: RULES, humans: [], pool: BOATS }), { list } = race.rings, gaps = list.slice(1).map((o, k) => o.s - list[k].s);
    const blocked = list.filter((o) => t.solids.some((q) => q.kind !== 'hazard' && Math.hypot(q.x - o.x, q.z - o.z) < o.r * 0.6 + q.r));
    console.log(`${t.def.id.padEnd(16)} ${String(t.length | 0).padStart(5)} m  ${list.length} a lap, ${race.rings.total} a race  raised ${list.filter((o) => o.raised).length} (${list.filter((o) => o.ramp).length} past ramps)  hidden ${list.filter((o) => o.path).length}  gaps ${f(Math.min(...gaps))} to ${f(Math.max(...gaps))} m${blocked.length ? `  BLOCKED at t ${blocked.map((o) => f(o.s / t.length, 3)).join(' ')}` : ''}`);
  }
  const each = Array.from({ length: seeds }, (_, s) => s + 1);
  if (mode === 'field' || mode === 'all') {
    console.log(`\nSix AI boats, ${tracks.length} tracks, ${seeds} seeds.`);
    const per = tracks.length * seeds, res = await pool(LEVELS.flatMap((l) => tracks.flatMap((_, t) => each.map((s) => [t, l.id, s]))));
    LEVELS.forEach((l, k) => {
      const r = res.slice(k * per, (k + 1) * per), all = r.flatMap((x) => x.all);
      console.log(`${l.id.padEnd(7)} finished ${r.reduce((a, x) => a + x.done, 0)}/${r.reduce((a, x) => a + x.of, 0)}  respawns ${r.reduce((a, x) => a + x.respawns, 0)}  low ${share(r, 'low')}  raised ${share(r, 'high')}  hidden ${share(r, 'side')}  centred ${f((100 * all.reduce((a, x) => a + x.clean, 0)) / all.reduce((a, x) => a + x.hit, 0))}% of hits  best streak ${f(mean(all.map((x) => x.best)), 1)}  points: winner ${f(mean(r.map((x) => Math.max(...x.all.map((y) => y.points)))))}, field ${f(mean(all.map((x) => x.points)))}  first over the line also wins ${f(100 * mean(r.map((x) => (x.all.find((y) => y.place === 1)?.line === 1 ? 1 : 0))))}%  time ${f(mean(all.map((x) => x.time)), 1)} s`);
      const bad = r.map((x, q) => (x.done < x.of ? tracks[Math.floor(q / seeds)].def.id : 0)).filter(Boolean); if (bad.length) console.log('  NOT FINISHED', bad.join(' '));
    });
  }
  if (mode === 'player' || mode === 'all') {
    console.log(`\nStand-in player against ${RULES.aiCount} AI, shipped tracks, ${seeds} seeds. Margin: points ahead of the best AI.`);
    const names = Object.keys(PILOTS), per = TRACKS.length * seeds, keys = LEVELS.flatMap((l) => names.map((n) => [l.id, n]));
    const res = await pool(keys.flatMap(([l, n]) => TRACKS.flatMap((_, t) => each.map((s) => [t, l, s, n]))));
    keys.forEach(([l, n], k) => {
      const r = res.slice(k * per, (k + 1) * per), m = r.map((x) => x.me);
      console.log(`${l.padEnd(7)} ${n.padEnd(8)} wins ${m.filter((x) => x.place === 1).length}/${per}  margin ${f(mean(r.map((x) => x.me.points - x.top)))}  points ${f(mean(m.map((x) => x.points)))}  rings ${f((100 * mean(m.map((x) => x.hit / x.met))))}%  place ${f(mean(m.map((x) => x.place)), 1)}, over the line ${f(mean(m.map((x) => x.line)), 1)}  time ${f(mean(m.map((x) => x.time)), 1)} s`);
    });
  }
  for (const w of crew) w.terminate();
}
