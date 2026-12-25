// Sprint report: whole races from A to B without a browser, on the real waves, with weather, traffic and water hazards on.
//
//   node tools/sprint-sim.mjs [--seeds 3] [--rules arcade] [--levels easy,normal,hard] [--calm] [--trace]
//
// Six AI boats. Per course and difficulty: finish of the winner and the last boat, respawns, missed checkpoints, hits a boat a minute,
// share of the time with boost in the meter, metres between first and last at half way, whirlpools and waves met, and where they stop.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { Track } from '../src/engine/track.js';
import { Race } from '../src/engine/race.js';
import { configureWaves } from '../src/engine/waves.js';
import { loadContent, resolveTheme } from '../src/engine/content.js';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; }, has = (k) => args.includes(`--${k}`);
const seeds = Number(opt('seeds', 3)), DT = 1 / 120, content = await loadContent(), rules = content.rules.find((r) => r.id === opt('rules', 'arcade')), levels = opt('levels', 'easy,normal,hard').split(',');

function run([c, difficulty, seed]) {
  const track = new Track(content.sprints[c]), th = resolveTheme(track.def), fair = has('calm'); configureWaves(th.waveAmp, th.waveSpeed, track.levelField());
  const race = new Race({ track, rules: { ...rules, aiCount: 6 }, humans: [], pool: content.boats, seed, difficulty, chaos: fair ? [] : content.chaosFor?.(track.def) ?? undefined, weather: fair ? null : content.weather, toys: fair ? null : content.toys });
  const r = { respawns: 0, missed: 0, hits: 0, whirl: 0, surf: 0, fuel: 0, spread: 0, notes: [] }; let n = 0, half = false, after = 0;
  while (after < 14 && race.clock < 600) {
    race.step(DT, []); if (race.settled) after += DT;
    if (!half && race.order[0].progress > track.length / 2) { half = true; r.spread = race.order[0].progress - race.order.at(-1).progress; }
    for (const e of race.entries) {
      const b = e.boat;
      if (e.finishTime === null) {
        n++; r.fuel += b.boost > 0;
        for (const ev of b.events) { r.respawns += ev.type === 'respawn'; r.missed += ev.type === 'cpMiss'; r.hits += ev.type === 'hit'; r.whirl += ev.type === 'whirl'; r.surf += ev.type === 'surf'; if (ev.type === 'respawn' || ev.type === 'cpMiss') r.notes.push(`${ev.type}@${b.loc.s | 0}`); }
      }
      b.events.length = 0;
    }
  }
  const t = race.entries.map((e) => e.finishTime).filter((x) => x !== null).sort((a, b) => a - b);
  return { ...r, win: t[0], last: t.at(-1), done: t.length, hits: r.hits / ((n * DT) / 60), fuel: r.fuel / n, rest: Math.max(...race.boats.map((b) => Math.abs(b.speed))), far: Math.max(...race.boats.map((b) => b.loc.s)) - track.length };
}
if (!isMainThread) { parentPort.on('message', (job) => parentPort.postMessage(run(job))); await new Promise(() => {}); }

const jobs = content.sprints.flatMap((_, c) => levels.flatMap((l) => Array.from({ length: seeds }, (_, s) => [c, l, s + 1])));
if (!jobs.length) { console.log('No sprints in the content.'); process.exit(); }
const crew = Array.from({ length: Math.max(1, Math.min(6, availableParallelism() - 1, jobs.length)) }, () => new Worker(new URL(import.meta.url), { argv: args }));
const out = await new Promise((done, fail) => {
  const res = []; let next = 0, left = jobs.length;
  for (const w of crew) { let mine; const more = () => { if (next < jobs.length) w.postMessage(jobs[(mine = next++)]); }; w.on('error', fail); w.on('message', (r) => { res[mine] = r; if (--left) more(); else done(res); }); more(); }
});
crew.forEach((w) => w.terminate());
for (let i = 0; i < jobs.length; i += seeds) {
  const r = out.slice(i, i + seeds), sum = (k) => r.reduce((a, x) => a + x[k], 0), m = (k, d = 1) => (sum(k) / seeds).toFixed(d);
  console.log(`${content.sprints[jobs[i][0]].id.padEnd(14)} ${jobs[i][1].padEnd(6)}  win ${m('win')}  last ${m('last')}  home ${sum('done')}/${seeds * 6}  respawns ${sum('respawns')}  missed ${sum('missed')}  hits/min ${m('hits')}  fuelled ${Math.round((sum('fuel') / seeds) * 100)}%  spread ${m('spread', 0)} m  whirlpools ${sum('whirl')}  waves ${sum('surf')}  at rest ${Math.max(...r.map((x) => x.rest)).toFixed(1)} m/s, ${m('far', 0)} m past${has('trace') ? `  ${r.flatMap((x) => x.notes).join(' ')}` : ''}`);
}
