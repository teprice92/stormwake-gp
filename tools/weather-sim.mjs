// Weather report: races without a browser, on the track's real waves and heights, with the weather on and off. No dependencies.
//
//   node tools/weather-sim.mjs [--seeds 2] [--level normal] [--track squall-line]
//
// Per track, 6 AI boats: finish of the winner and the last boat, respawns, wall and rock hits a boat a minute,
// and the share of time off the course. Then what the wind does to a player who holds a straight line.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { Track } from '../src/engine/track.js';
import { Race } from '../src/engine/race.js';
import { Boat, normalizeBoost } from '../src/engine/boat.js';
import { configureWaves } from '../src/engine/waves.js';
import { resolveTheme } from '../src/engine/content.js';
import { TRACKS, WEATHER_PHASES, weatherAt } from '../src/content/tracks.js';
import { Weather } from '../src/engine/weather.js';
import { BOATS } from '../src/content/boats.js';
import { RULESETS } from '../src/content/rules.js';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const seeds = Number(opt('seeds', 2)), level = opt('level', 'normal'), DT = 1 / 120;
const sea = (track) => { const th = resolveTheme(track.def); configureWaves(th.waveAmp, th.waveSpeed, track.levelField()); };

function field([t, on, seed]) {
  const track = new Track(TRACKS[t]); sea(track);
  const race = new Race({ track, rules: { ...RULESETS[0], aiCount: 6 }, humans: [], pool: BOATS, seed, difficulty: level, weather: on ? weatherAt : null });
  let respawns = 0, hits = 0, off = 0, n = 0;
  while (race.finished < 6 && race.clock < 600) {
    race.step(DT, []);
    for (const e of race.entries) {
      const b = e.boat; if (e.finishTime !== null) { b.events.length = 0; continue; }
      n++; off += b.offCourse;
      for (const ev of b.events) { if (ev.type === 'respawn') respawns++; if (ev.type === 'hit') hits++; }
      b.events.length = 0;
    }
  }
  const times = race.entries.map((e) => e.finishTime).filter((x) => x !== null).sort((a, b) => a - b);
  return { win: times[0], last: times.at(-1), done: times.length, respawns, hits: hits / (n * DT / 60), off: off / n };
}
if (!isMainThread) { parentPort.on('message', (job) => parentPort.postMessage(field(job))); await new Promise(() => {}); }

const only = opt('track');
const jobs = TRACKS.flatMap((d, t) => only && d.id !== only ? [] : [false, true].flatMap((on) => Array.from({ length: seeds }, (_, s) => [t, on, s + 1])));
const crew = Array.from({ length: Math.max(1, Math.min(6, availableParallelism() - 1)) }, () => new Worker(new URL(import.meta.url), { argv: args }));
const out = await new Promise((done, fail) => {
  const res = []; let next = 0, left = jobs.length;
  for (const w of crew) { let mine; const more = () => { if (next < jobs.length) w.postMessage(jobs[(mine = next++)]); }; w.on('error', fail); w.on('message', (r) => { res[mine] = r; if (--left) more(); else done(res); }); more(); }
});
crew.forEach((w) => w.terminate());
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
for (let i = 0; i < jobs.length; i += seeds) {
  const r = out.slice(i, i + seeds), m = (k) => mean(r.map((x) => x[k]));
  console.log(`${TRACKS[jobs[i][0]].id.padEnd(15)} ${jobs[i][1] ? 'weather' : 'calm   '}  win ${m('win').toFixed(1)}  last ${m('last').toFixed(1)}  finished ${r.reduce((a, x) => a + x.done, 0)}/${seeds * 6}  respawns ${r.reduce((a, x) => a + x.respawns, 0)}  hits/min ${m('hits').toFixed(1)}  off course ${(100 * m('off')).toFixed(1)}%`);
}

// Hands off the wheel, across the wind on open water, for each boat weight: metres blown sideways in one whole gust.
const flat = { h: 0, locate: (x, z, i, o = {}) => Object.assign(o, { i: 0, s: 0, lat: 0, tx: 0, tz: 1 }), limit: (s, l, o) => Object.assign(o, { over: -9, side: 1, path: null }), rampAt: () => null, at: () => ({ x: 0, z: 0, yaw: 0 }), index: () => 0, n: 100 };
configureWaves(0.05, 1);
for (const phase of ['chop', 'squall', 'storm']) {
  const row = BOATS.map((def) => {
    const w = new Weather(() => ({ ...WEATHER_PHASES[phase], phase, nextPhase: null, remainingSec: 9, warning: false }), 1), b = new Boat(def, normalizeBoost(), 'x');
    b.place(flat, 0, 0, 0); b.vz = 45; let from = null, far = 0, c = 0;
    for (let i = 0; i < 120 * 20; i++) {
      w.from = Math.PI / 2; w.step(DT, (c += DT)); b.step(DT, c, { throttle: 1, brake: 0, steer: 0 }, flat, w.wind);
      if (w.gust.on && !w.gust.coming) { from ??= b.x; far = Math.abs(b.x - from); } else if (from !== null) break;
    }
    return far;
  });
  console.log(`${phase.padEnd(7)} one gust moves an unsteered boat ${Math.min(...row).toFixed(1)} to ${Math.max(...row).toFixed(1)} m sideways in 3 s`);
}
