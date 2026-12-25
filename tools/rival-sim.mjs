// Rival report: races without a browser on each rival's home track, weather, traffic and water hazards on.
//
//   node tools/rival-sim.mjs [--seeds 4] [--rules arcade] [--levels easy,normal,hard]
//
// The stand-in player of balance-sim.mjs drives a stock boat against the rival and the fleet. Per rival and difficulty: races won
// against it, seconds ahead of it (minus: behind), the rival's place among the AI boats, its respawns, and how often it changed
// places with the player.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { Track } from '../src/engine/track.js';
import { Race } from '../src/engine/race.js';
import { Driver } from '../src/engine/ai.js';
import { rng } from '../src/engine/util.js';
import { configureWaves } from '../src/engine/waves.js';
import { loadContent, resolveTheme } from '../src/engine/content.js';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const seeds = Number(opt('seeds', 4)), DT = 1 / 120, content = await loadContent();
const rules = content.rules.find((r) => r.id === opt('rules', 'arcade')), levels = opt('levels', 'easy,normal,hard').split(',');
const PILOT = Object.freeze({ id: 'pilot', pace: [1, 0], hold: 0, line: 0, wander: 1, react: 0, slew: 16, boost: 0.55, smart: false, dare: 0, start: 0, restraint: 0, manners: 0, chase: 0, ease: 0, chaseUp: 0 });

function duel([r, difficulty, seed]) {
  const rival = content.rivals[r], track = new Track(content.tracks.find((t) => t.id === rival.trackId)), th = resolveTheme(track.def); configureWaves(th.waveAmp, th.waveSpeed, track.levelField());
  const def = content.boats[(seed * 3 + r) % content.boats.length], pool = content.boats.filter((b) => b !== def);
  const race = new Race({ track, rules, humans: [def], pool, seed, difficulty, rival, chaos: content.chaosFor?.(track.def) ?? undefined, weather: content.weather, toys: content.toys });
  const me = race.humans[0], boss = race.rival, pilot = new Driver(rng(seed + 99), 1, PILOT); let respawns = 0, swaps = 0, led = null;
  while ((me.finishTime === null || boss.finishTime === null) && race.clock < 900) {
    const i = { ...pilot.update(DT, me.boat, track, race.boats, race.pickups, undefined, null, race.weather.rough, race.toys.active ? race.toys : null, race.clock) };
    if (!pilot.wantBoost && me.boat.boost > 0 && !i.brake) i.boost = i.throttle > 0.5 && Math.abs(i.steer) < 0.35 && !me.boat.plunge && !track.fallAt(me.boat.loc.s, 90, 0);
    race.step(DT, [i]);
    const now = me.progress > boss.progress; if (race.clock > 8 && me.finishTime === null && led !== now) { if (led !== null) swaps++; led = now; }
    for (const b of race.boats) { if (b === boss.boat) for (const e of b.events) respawns += e.type === 'respawn'; b.events.length = 0; }
  }
  const ai = race.entries.filter((e) => e.player < 0).sort((a, b) => (a.finishRank ?? 99) - (b.finishRank ?? 99));
  return { won: !!race.beaten, gap: boss.finishTime - me.finishTime, place: ai.indexOf(boss) + 1, respawns, swaps, done: boss.finishTime !== null };
}
if (!isMainThread) { parentPort.on('message', (job) => parentPort.postMessage(duel(job))); await new Promise(() => {}); }

const jobs = content.rivals.flatMap((_, r) => levels.flatMap((l) => Array.from({ length: seeds }, (_, s) => [r, l, s + 1])));
const crew = Array.from({ length: Math.max(1, Math.min(6, availableParallelism() - 1, jobs.length)) }, () => new Worker(new URL(import.meta.url), { argv: args }));
const out = await new Promise((done, fail) => {
  const res = []; let next = 0, left = jobs.length;
  for (const w of crew) { let mine; const more = () => { if (next < jobs.length) w.postMessage(jobs[(mine = next++)]); }; w.on('error', fail); w.on('message', (r) => { res[mine] = r; if (--left) more(); else done(res); }); more(); }
});
crew.forEach((w) => w.terminate());
const line = (name, r) => { const m = (k) => (r.reduce((a, x) => a + Number(x[k]), 0) / r.length).toFixed(1); console.log(`${name}  beaten ${r.filter((x) => x.won).length}/${r.length}  gap ${m('gap')} s  place among AI ${m('place')}  lead changes ${m('swaps')}  respawns ${r.reduce((a, x) => a + x.respawns, 0)}  home ${r.filter((x) => x.done).length}/${r.length}`); };
for (let i = 0; i < jobs.length; i += seeds) line(`${content.rivals[jobs[i][0]].name.padEnd(14)} ${jobs[i][1].padEnd(6)}`, out.slice(i, i + seeds));
for (const l of levels) line(`${'ALL'.padEnd(14)} ${l.padEnd(6)}`, out.filter((_, i) => jobs[i][1] === l));
