// Whirlpool and wave machine report: races without a browser on the tracks that have them, with the toys on and off, weather on.
//
//   node tools/toys-sim.mjs [--seeds 2] [--level normal]
//
// Per track, 6 AI boats: finish of the winner and the last boat, respawns, hits a boat a minute, how often a whirlpool caught
// somebody, how long it held on at most, and waves ridden.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { Track } from '../src/engine/track.js';
import { Race } from '../src/engine/race.js';
import { configureWaves } from '../src/engine/waves.js';
import { resolveTheme } from '../src/engine/content.js';
import { TRACKS, hazardsForTrack, weatherAt } from '../src/content/tracks.js';
import { BOATS } from '../src/content/boats.js';
import { RULESETS } from '../src/content/rules.js';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const seeds = Number(opt('seeds', 2)), level = opt('level', 'normal'), DT = 1 / 120;

function field([t, on, seed]) {
  const track = new Track(TRACKS[t]), th = resolveTheme(track.def); configureWaves(th.waveAmp, th.waveSpeed, track.levelField());
  const race = new Race({ track, rules: { ...RULESETS[0], aiCount: 6 }, humans: [], pool: BOATS, seed, difficulty: level, weather: weatherAt, toys: on ? hazardsForTrack : null });
  const r = { respawns: 0, hits: 0, caught: 0, surfs: 0, held: 0 }; let n = 0;
  while (race.finished < 6 && race.clock < 600) {
    race.step(DT, []);
    for (const { boat: b, finishTime } of race.entries) {
      if (finishTime === null) {
        n++; r.held = Math.max(r.held, b.whirl?.t || 0);
        for (const ev of b.events) { r.respawns += ev.type === 'respawn'; r.hits += ev.type === 'hit'; r.caught += ev.type === 'whirl'; r.surfs += ev.type === 'surf'; }
      }
      b.events.length = 0;
    }
  }
  const times = race.entries.map((e) => e.finishTime).filter((x) => x !== null).sort((a, b) => a - b);
  return { ...r, win: times[0], last: times.at(-1), done: times.length, hits: r.hits / ((n * DT) / 60) };
}
if (!isMainThread) { parentPort.on('message', (job) => parentPort.postMessage(field(job))); await new Promise(() => {}); }

const jobs = TRACKS.flatMap((d, t) => { const p = hazardsForTrack(d, 'race'); return p.whirlpools.length + p.waveMachines.length ? [false, true].flatMap((on) => Array.from({ length: seeds }, (_, s) => [t, on, s + 1])) : []; });
const crew = Array.from({ length: Math.max(1, Math.min(6, availableParallelism() - 1, jobs.length)) }, () => new Worker(new URL(import.meta.url), { argv: args }));
const out = await new Promise((done, fail) => {
  const res = []; let next = 0, left = jobs.length;
  for (const w of crew) { let mine; const more = () => { if (next < jobs.length) w.postMessage(jobs[(mine = next++)]); }; w.on('error', fail); w.on('message', (r) => { res[mine] = r; if (--left) more(); else done(res); }); more(); }
});
crew.forEach((w) => w.terminate());
for (let i = 0; i < jobs.length; i += seeds) {
  const r = out.slice(i, i + seeds), sum = (k) => r.reduce((a, x) => a + x[k], 0), m = (k) => (sum(k) / seeds).toFixed(1);
  console.log(`${TRACKS[jobs[i][0]].id.padEnd(15)} ${jobs[i][1] ? 'toys' : 'none'}  win ${m('win')}  last ${m('last')}  finished ${sum('done')}/${seeds * 6}  respawns ${sum('respawns')}  hits/min ${m('hits')}  caught ${sum('caught')}  held at most ${Math.max(...r.map((x) => x.held)).toFixed(2)} s  waves ridden ${sum('surfs')}`);
}
