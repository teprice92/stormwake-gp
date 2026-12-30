import { clamp, fmtTime, ordinal, smooth } from './util.js';
import { CRASH } from './crash.js';
import { RING_COLOR } from './rings.js';
import { MEDALS, fmtGap, fmtMs } from './trial.js';
import { emblem } from './rivalView.js';
import { PHASES, phaseName } from './weather.js';

const PCOL = ['#ff7a2b', '#2fd4ff', '#b7ff3c', '#ff5fc4'];
const PICKUP = { blue: '#1f8bff', red: '#ff2a2a' };       // on the map
const TRAFFIC = { police: '#5b8cff', tour: '#ffc24a', creature: '#ff5a3c' };
const NEARBY = 640;                    // metres of a sprint that fit on its map
export const playerColor = (p) => PCOL[p % PCOL.length];

const setText = (el, v) => { if (el._t !== v) { el._t = v; el.textContent = v; } };
const setClass = (el, c, on) => { if (el[`_c${c}`] !== on) { el[`_c${c}`] = on; el.classList.toggle(c, on); } };

/** Position an element over one viewport (0..1). --il, --it, --ir, --ib keep its contents clear of notches on the screen's own edges. */
export function placeRect(el, [x, y, w, h]) {
  Object.assign(el.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` });
  const edges = { l: x === 0, t: y === 0, r: x + w > 0.99, b: y + h > 0.99 };
  for (const k in edges) el.style.setProperty(`--i${k}`, edges[k] ? `var(--s${k})` : '0px');
}

/** HUD for one viewport. Pure DOM, sized with container units so it fits any split. */
export class Hud {
  constructor(root, entry, race, solo) {
    this.e = entry; this.race = race;
    const el = (this.el = document.createElement('div'));
    el.className = 'hud';
    el.style.setProperty('--p', playerColor(entry.player));
    el.innerHTML = `
      <div class="speedlines"></div><div class="vignette"></div><div class="h-fade" data-k="fade"></div>
      ${race.trial ? '<div class="h-gap" data-k="gapbox"><span>GHOST</span><b data-k="gap"></b></div>' : '<div class="h-pos"><b data-k="pos"></b><sup data-k="ord"></sup><i data-k="of"></i></div>'}
      ${solo ? '' : `<div class="h-tag">P${entry.player + 1}</div>`}
      <div class="h-lap${race.trial ? ' h-clock' : ''}"><span>${race.trial ? 'TIME TRIAL' : race.sprint ? (race.sprint.count > 9 ? 'CP' : 'CHECKPOINT') : 'LAP'}</span><b data-k="lap"></b><em data-k="time"></em>${race.trial ? '<small data-k="goal"></small>' : ''}<small data-k="best"></small><small class="h-eyes" data-k="eyes"></small></div>
      ${race.rings ? '<div class="h-rings"><b data-k="pts"></b><span>PTS</span><em data-k="streak"></em></div>' : ''}
      ${race.sprint ? `<div class="h-route${race.rings || race.rival ? ' low' : ''}"><b data-k="dist"></b><span data-k="togo"></span><canvas width="520" height="64" data-k="rail"></canvas></div>` : ''}
      ${race.rival ? '<div class="h-rival" data-k="rival"><b data-k="rvName"></b><span data-k="rvGap"></span></div>' : ''}
      <canvas class="h-map" width="200" height="200"></canvas>
      <div class="h-speed"><div><b data-k="mph"></b><span>MPH</span></div>
        <div class="h-boost" data-k="meter"><i data-k="bar"></i><u></u></div><span class="h-bl" data-k="bl">BOOST</span></div>
      <div class="h-draft" data-k="draft"><b>SLIPSTREAM</b><i><u data-k="pull"></u></i></div>
      ${race.weather.at && !race.trial ? '<div class="h-wx" data-k="wx"><svg viewBox="-12 -12 24 24" data-k="vane" aria-hidden="true"><path d="M0-11 8 2 2.6 .6V11h-5.2V.6L-8 2Z"/></svg><b data-k="sky"></b><span data-k="next"></span></div>' : ''}
      <div class="h-traffic" data-k="traffic"><b data-k="who"></b><span data-k="where"></span></div>
      ${race.toys.active ? '<div class="h-toy" data-k="toy"><b data-k="toyName"></b><span data-k="toyDo"></span></div>' : ''}
      <div class="h-msg" data-k="msg" aria-live="polite"></div><div class="h-pops" data-k="pops"></div>
      <div class="h-count" data-k="count"></div><div class="h-warn" data-k="warn"></div>`;
    this.k = {};
    el.querySelectorAll('[data-k]').forEach((n) => { this.k[n.dataset.k] = n; });
    if (race.rival) { const { rival } = race.rival; this.k.rival.style.setProperty('--r', rival.boat.colors.accent); this.k.rival.prepend(emblem(rival)); setText(this.k.rvName, rival.name.toUpperCase()); this.led = null; }
    this.lines = el.querySelector('.speedlines');
    this.map = el.querySelector('.h-map').getContext('2d');
    this._mapPath(race.track); this.seen = new Map();
    root.append(el);
    this.msgUntil = 0; this.lastCount = '';
  }

  place(rect) { placeRect(this.el, rect); }
  /** Make room for the on-screen controls: map to the top, speed and boost to the middle. */
  touch(on) { setClass(this.el, 'touch', on); }

  _mapPath(t) {
    // A sprint is far too long to show whole: the map moves along with the boat, and the bar under the position shows the rest.
    const b = t.bounds, s = t.open ? 172 / NEARBY : 172 / Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
    this.scale = s; this.mx = (x) => 100 + (x - b.cx) * s; this.mz = (z) => 100 + (z - b.cz) * s;
    // A sprint's line comes in pieces, so that only those near the boat are drawn. They overlap by a point, or there would be gaps.
    this.paths = []; const each = t.open ? 150 : Infinity;
    for (let from = 0; from < t.n - 1; from += each) {
      const path = new Path2D(), to = Math.min(t.n - 1, from + each); this.paths.push(path); path.s = t.sOf(from); path.e = t.sOf(to);
      for (let i = from; i <= to; i += 3) path[i > from ? 'lineTo' : 'moveTo'](this.mx(t.x[i]), this.mz(t.z[i]));
      if (t.open) path.lineTo(this.mx(t.x[to]), this.mz(t.z[to]));
    }
    if (!t.open) this.paths[0].closePath();
  }

  /** A hidden path goes on the map once somebody has been down it. */
  _sidePath(c) {
    const t = this.race.track, p = {}, path = new Path2D();
    for (let s = c.s0; s <= c.s1; s += 6) { t.at(s, c.side * c.centre(s), p); path[s === c.s0 ? 'moveTo' : 'lineTo'](this.mx(p.x), this.mz(p.z)); }
    return path;
  }

  /** The run as a bar: checkpoints done and to come, the finish, and where everybody is. */
  _route() {
    const { e, race, k } = this, { sprint, track } = race; if (!sprint) return;
    const left = sprint.left(e), home = e.finishTime !== null, L = track.length;
    setText(k.dist, home ? 'FINISHED' : left >= 1000 ? `${(Math.ceil(left / 10) / 100).toFixed(2)} KM` : left > 300 ? `${Math.round(left / 10) * 10} M` : `${Math.round(left)} M`); setText(k.togo, home ? '' : 'TO FINISH');
    const c = (this.rail ||= k.rail.getContext('2d')), x = (s) => 20 + 470 * clamp(s / L, 0, 1), y = 34, me = e.boat.loc.s;
    c.clearRect(0, 0, 520, 64); c.lineCap = 'round';
    const line = (a, b, color, w) => { c.strokeStyle = color; c.lineWidth = w; c.beginPath(); c.moveTo(a, y); c.lineTo(b, y); c.stroke(); };
    line(x(0), x(L), 'rgba(3,10,28,.75)', 18); line(x(0), x(L), 'rgba(255,255,255,.4)', 7); line(x(0), x(home ? L : me), '#28f0c0', 7);
    // Two dozen checkpoints have to fit as well as eight.
    const room = 470 * Math.min(...sprint.gates.map((g, i) => g - (sprint.gates[i - 1] ?? 0))) / L, dot = clamp(room * 0.36, 3, 7);
    sprint.gates.forEach((g, i) => {
      if (i === sprint.count) { for (let q = 0; q < 12; q++) { c.fillStyle = (q + Math.floor(q / 3)) % 2 ? '#0a0f18' : '#fff'; c.fillRect(x(g) - 4 + (q % 3) * 7, y - 14 + Math.floor(q / 3) * 7, 7, 7); } return; }
      const done = i < e.leg.next, now = i === e.leg.next; c.beginPath(); c.arc(x(g), y, now ? Math.max(7, dot * 1.45) : dot, 0, 7); c.fillStyle = done ? '#28f0c0' : now ? (e.leg.missed ? '#ff4b3a' : '#ffd257') : '#dbe6f5'; c.fill(); c.lineWidth = dot < 6 ? 2 : 3; c.strokeStyle = '#03101f'; c.stroke();
    });
    for (let i = race.order.length - 1; i >= 0; i--) { const o = race.order[i]; if (o !== e) { c.beginPath(); c.arc(x(o.boat.loc.s), y - 20, 5, 0, 7); c.fillStyle = o.player >= 0 ? playerColor(o.player) : '#c3d1e4'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#03101f'; c.stroke(); } }
    const q = x(me); c.beginPath(); c.moveTo(q, y - 8); c.lineTo(q - 11, y - 28); c.lineTo(q + 11, y - 28); c.closePath(); c.fillStyle = playerColor(e.player); c.fill(); c.lineWidth = 3; c.strokeStyle = '#fff'; c.stroke();
  }

  message(text, sub = '', dur = 1.9) {
    const m = this.k.msg; m.innerHTML = ''; m.dataset.gap = '';
    const b = document.createElement('b'); b.textContent = text; m.append(b);
    if (sub) { const s = document.createElement('span'); s.textContent = sub; m.append(s); }
    m.classList.remove('in'); void m.offsetWidth; m.classList.add('in');
    this.msgUntil = this.race.time + dur;
  }

  pop(text, kind = '') {
    const p = document.createElement('div'); p.textContent = text; p.className = kind;
    this.k.pops.append(p);
    while (this.k.pops.children.length > 3) this.k.pops.firstChild.remove();
    setTimeout(() => p.remove(), kind === 'rival' ? 3200 : 1300);
  }

  /** The duel within the race: who is ahead, by how much, and every time that changes. */
  _rival() {
    const { e, race, k } = this, r = race.rival; if (!r) return;
    const by = r.progress - e.progress, over = e.finishTime !== null, won = race.beaten?.player === e.player;
    if (over) {
      const sec = r.finishTime === null ? null : r.finishTime - e.finishTime;
      setText(k.rvGap, sec === null ? 'STILL RACING' : `${Math.abs(sec).toFixed(2)} S ${sec > 0 ? 'BEHIND' : 'AHEAD'}`); setClass(k.rival, 'down', r.finishTime === null || sec > 0); return;
    }
    if (r.finishTime !== null) setText(k.rvGap, 'FINISHED'); else setText(k.rvGap, race.clock < 1 ? 'YOUR RIVAL' : `${(Math.abs(by) / Math.max(22, by > 0 ? e.boat.speed : r.boat.speed)).toFixed(1)} S ${by > 0 ? 'AHEAD' : 'BEHIND'}`);
    const led = Math.abs(by) < 4 ? this.led : by < 0; setClass(k.rival, 'down', !!led || won);
    if (led !== this.led) { if (this.led !== null && race.clock > 6) this.pop(led ? `PASSED ${r.boat.name.toUpperCase()}` : `${r.boat.name.toUpperCase()} GOT PAST`, led ? 'green' : 'red'); this.led = led; }
  }

  /** Something is coming through: say what and from where until it is out of the way. */
  warn(v) { this.visitor = v; this.k.traffic.dataset.kind = v.type; setText(this.k.who, v.name); }
  _traffic() {
    const v = this.visitor; if (!v) return;
    const L = this.race.track.loop, b = this.e.boat; let d = v.loc.s - b.loc.s; if (d > L / 2) d -= L; else if (d < -L / 2) d += L;
    const chase = v.behavior === 'pursue', over = !v.active || this.e.finishTime !== null || (chase ? d > 14 || d < -190 : d < -4 || d > 350);
    setClass(this.k.traffic, 'on', !over); if (over) { this.visitor = null; return; }
    const side = (v.hold ?? v.lat) < b.loc.lat ? 'LEFT' : 'RIGHT';
    setText(this.k.where, chase ? `${d < -12 ? 'BEHIND YOU, ' : ''}PASSING ${side}` : `${v.behavior === 'breach' ? 'BREACHING' : 'CROSSING'} AHEAD  ${Math.max(0, Math.round(d / 10) * 10)} M`);
  }

  /** A whirlpool or a wave machine ahead: which it is, how far, and what to do about it. */
  _toy() {
    const { e, race, k } = this, b = e.boat; if (!k.toy) return;
    const w = b.whirl && !b.whirl.free && b.whirl.told ? b.whirl.pool : null, next = race.clock > 0 && e.finishTime === null ? w ? { toy: w, d: 0 } : race.toys.ahead(b.loc.s) : null, { toy } = next || {};
    if (toy?.kind === 'pool' && this.toldOf !== toy) this.newPool = true;
    this.toldOf = toy?.kind === 'pool' ? toy : next ? this.toldOf : null;
    setClass(k.toy, 'on', !!next); if (!next) return;
    const side = toy.lat < b.loc.lat ? 'LEFT' : 'RIGHT', far = next.d > 8 ? `${Math.round(next.d / 10) * 10} M` : '';
    if (toy.kind === 'pool') {
      setText(k.toyName, w ? 'CAUGHT' : 'WHIRLPOOL');
      // Out is whichever way takes it from the middle, seen from the helm.
      const out = (b.x - toy.x) * -Math.cos(b.yaw) + (b.z - toy.z) * Math.sin(b.yaw) > 0 ? 'RIGHT' : 'LEFT', hit = Math.abs(toy.lat - b.loc.lat) < toy.r + 3;
      setText(k.toyDo, w ? `STEER ${out}${b.boost > 0 ? ' OR BOOST' : ''}` : hit ? `KEEP ${toy.lat < 0 ? 'RIGHT' : 'LEFT'}  ${far}` : `ON YOUR ${side}  ${far}`);
    } else {
      setText(k.toyName, toy.phase === 'tell' ? `WAVES IN ${Math.ceil(toy.left)}` : 'WAVES!'); setText(k.toyDo, `RIDE ${toy.lat < 0 ? 'LEFT' : 'RIGHT'}${far && `  ${far}`}`);
    }
    setClass(k.toy, 'hot', !!w || toy.phase === 'pulse'); k.toy.dataset.kind !== toy.kind && (k.toy.dataset.kind = toy.kind);
  }

  /** The weather is about to turn. */
  forecast({ phase, sec }) { this.pop(phase === 'calm' ? 'CALM WATER AHEAD' : phase === 'clearing' ? 'SKY IS CLEARING' : `${phaseName(phase)} IN ${Math.ceil(sec)} S`, phase === 'clearing' || phase === 'calm' ? 'green' : 'red'); }
  /** What it is doing now, what comes next, and an arrow for where the wind will push you: up is straight ahead. */
  _sky() {
    const { k } = this; if (!k.wx) return;
    const { now, wind, gust } = this.race.weather;
    setText(k.sky, phaseName(now.phase)); if (k.wx._p !== now.phase) { k.wx._p = now.phase; k.wx.style.setProperty('--w', PHASES[now.phase]?.tone || '#fff'); }
    setText(k.next, gust.coming ? 'GUST COMING' : now.warning && now.nextPhase ? `${phaseName(now.nextPhase)} IN ${Math.ceil(now.remainingSec)}` : gust.power > 0.1 ? 'GUST' : '');
    setClass(k.wx, 'warn', gust.coming || now.warning); setClass(k.wx, 'wind', wind.level > 0.03); setClass(k.wx, 'gust', gust.coming || gust.power > 0.1);
    k.vane.style.transform = `rotate(${(this.e.boat.yaw - wind.yaw).toFixed(2)}rad) scale(${(0.55 + 0.45 * Math.min(1, wind.level * 1.6 + (gust.coming ? 0.4 : 0))).toFixed(2)})`;
  }

  /** Kick the meter so a pickup registers without looking for the number. */
  _gain() { const c = this.k.meter.classList; c.remove('got'); void this.k.meter.offsetWidth; c.add('got'); }

  event(ev) {
    switch (ev.type) {
      case 'pickup': this._gain(); return this.pop(ev.amount > 0.005 ? `BOOST  +${Math.round(ev.amount * 100)}%` : 'BOOST FULL', ev.tier);
      case 'land': return ev.fall > 12 && this.pop(`${Math.round(ev.fall)} M DROP`);
      case 'crash': return this.message('WRECKED', '', 1.6);
      case 'reborn': return this.pop('BACK IN THE RACE', 'green');
      case 'activate': return this.pop('GATE OPEN', 'green');
      case 'traffic': return this.pop(`${ev.name.toUpperCase()}!`, 'red');
      case 'smash': return this.pop('SMASH!', 'red');
      case 'eye': return ev.fresh ? this.message(ev.count === ev.total ? 'ALL STORM EYES' : 'STORM EYE', `${ev.count} OF ${ev.total}`, 1.6) : this.pop('STORM EYE  FOUND BEFORE');
      case 'launch': return this.message('ROCKET START', '', 1.3);
      case 'checkpoint': if (this.race.trial) return this._split();
        if (ev.of) return this.message(ev.last ? 'FINAL STRETCH' : `CHECKPOINT ${ev.cp}/${ev.of}`, ev.split > 0.005 ? `+${ev.split.toFixed(2)}` : 'FASTEST', 1.1);
        return this.message('CHECKPOINT', ev.split > 0.005 ? `+${ev.split.toFixed(2)}` : 'FASTEST', 1.1);
      case 'lap': return this.message(ev.last ? 'FINAL LAP' : `LAP ${ev.lap}`, `${fmtTime(ev.time)}${ev.best ? '  BEST' : ''}`);
      case 'cpMiss': return this.message('', `GO BACK THROUGH CHECKPOINT ${ev.cp}, OR WAIT`, 2.4);
      case 'respawn': return this.race.sprint && this.pop(this.e.leg.next ? `BACK TO CHECKPOINT ${this.e.leg.next}` : 'BACK TO THE START');
      case 'whirl': return this.pop('WHIRLPOOL!', 'red');
      case 'whirlOut': return this.pop('BROKE FREE', 'green');
      case 'whirlFree': return this.pop('IT LETS YOU GO');
      case 'surf': return this.pop('RIDING THE WAVE', 'blue');
      case 'ring': return this.pop(`${ev.hidden ? 'HIDDEN ' : ev.raised ? 'HIGH ' : ''}RING  +${ev.gained}${ev.centred ? '  CENTRED' : ''}`, 'ring');
      case 'ringMiss': return this.pop(`${ev.hidden ? 'HIDDEN RING' : ev.raised ? 'HIGH RING' : 'RING'} MISSED${ev.lost > 1 ? `  STREAK OF ${ev.lost} LOST` : ''}`, 'miss');
      case 'rivalBeaten': { const { rival } = this.race.rival, { fresh } = this.race.beaten;
        this.k.rival.classList.add('won'); return this.pop(`${rival.name.toUpperCase()} BEATEN${fresh ? `\n${rival.boat.name.toUpperCase()} UNLOCKED` : ''}`, 'rival'); }
      case 'finish': if (this.race.trial) return this._home(this.race.trial.result);
        if (this.race.rings) return this.message(`${this.e.ring.points.toLocaleString('en')} PTS`, `FINISHED  ${fmtTime(this.e.finishTime)}`, 1e9);
        return this.message(`${ev.rank}${ordinal(ev.rank)}`, `FINISHED  ${fmtTime(this.e.finishTime)}`, 1e9);
    }
  }

  // ---- time trial ----
  /** Checkpoint: the time so far, and how that compares with the ghost at the same spot. */
  _split() {
    const { trial, clock } = this.race, gap = trial.gap(this.e, clock);
    this.message(this.race.sprint ? (this.race.sprint.closing(this.e) ? 'FINAL STRETCH' : `CHECKPOINT ${this.e.leg.next}/${this.race.sprint.count}`) : 'CHECKPOINT', gap === null ? fmtTime(clock) : `${fmtGap(gap)} ${gap < 0 ? 'AHEAD' : 'BEHIND'}`, 1.1);
    this.k.msg.dataset.gap = gap === null ? '' : gap < 0 ? 'up' : 'down';
  }
  _home(r) {
    const said = [r.record ? (r.was ? 'NEW RECORD' : 'FIRST TIME SET') : fmtGap(r.timeSec - r.was.timeSec, 3), r.medal && `${r.medal.toUpperCase()} MEDAL`];
    this.message(fmtMs(r.timeSec), said.filter(Boolean).join('  '), 1e9);
  }
  _clock() {
    const { e, race, k } = this, { trial } = race, clock = Math.max(0, race.clock), home = e.finishTime !== null;
    setText(k.time, home ? fmtMs(e.finishTime) : fmtTime(clock));
    setText(k.best, trial.best ? `BEST ${fmtMs(trial.best.timeSec)}` : 'NO TIME YET');
    // The best medal still in reach, so the goal moves down as the clock runs past it.
    const next = !home && trial.targets && MEDALS.find((m) => clock <= trial.targets[m]);
    setText(k.goal, next ? `${next.toUpperCase()} ${fmtTime(trial.targets[next])}` : ''); if (next && k.goal.dataset.medal !== next) k.goal.dataset.medal = next;
    const gap = home ? this.gap ?? null : trial.gap(e, clock); this.gap = gap;
    setClass(k.gapbox, 'on', gap !== null); if (gap === null) return;
    setText(k.gap, fmtGap(gap)); setClass(k.gapbox, 'up', gap < 0);
  }

  update() {
    const { e, race, k } = this, b = e.boat, clock = race.clock;
    // A wreck fades out as the boat is put back, and in again with it.
    const dark = e.wreck ? smooth(0.35, 0, e.wreck.left) : e.shield > 0 && CRASH.shield - e.shield < 0.5 ? 1 - (CRASH.shield - e.shield) / 0.5 : 0; if (dark !== this.dark) k.fade.style.opacity = this.dark = dark;
    if (race.trial) this._clock();
    else {
      const place = race.rings ? e.place : e.position;           // by points in Ring Master
      setText(k.pos, String(place)); setText(k.ord, ordinal(place)); setText(k.of, `/${race.entries.length}`);
      setText(k.lap, race.sprint ? `${Math.min(e.leg.next, race.sprint.count)}/${race.sprint.count}` : `${Math.min(e.lap, race.laps)}/${race.laps}`);
      setText(k.time, fmtTime(e.finishTime ?? Math.max(0, clock)));
      setText(k.best, !race.sprint && Number.isFinite(e.bestLap) ? `BEST ${fmtTime(e.bestLap)}` : '');
    }
    const { eyes, found } = race.drama; setText(k.eyes, eyes.length ? `STORM EYES ${found}/${eyes.length}` : '');
    if (race.rings) { const g = e.ring; setText(k.pts, g.points.toLocaleString('en')); setText(k.streak, g.streak > 1 ? `STREAK ${g.streak}` : `RINGS ${g.hit}/${race.rings.total}`); }
    if (b.path && !this.seen.has(b.path)) this.seen.set(b.path, this._sidePath(b.path));
    setText(k.mph, String(Math.round(Math.abs(b.speed) * 2.237)));
    k.bar.style.transform = `scaleX(${b.boost.toFixed(3)})`;
    setClass(this.el, 'boosting', b.boosting);
    setClass(this.el, 'full', b.boost > 0.985);
    setText(k.bl, b.boosting ? 'BOOSTING' : b.boost > 0 ? 'ROCKETS READY' : 'GRAB A PICKUP');
    setClass(k.draft, 'on', b.draft > 0.12); k.pull.style.transform = `scaleX(${b.draft.toFixed(2)})`;
    const sl = clamp((Math.abs(b.speed) - 46) / 30, 0, 1);
    this.lines.style.opacity = (sl * 0.35 + (b.boosting ? 0.45 : 0) + 0.3 * b.draft + (b.surfing ? 0.3 : 0) + (b.plunge ? 0.5 : 0)).toFixed(2);
    if (this.msgUntil && race.time > this.msgUntil) { k.msg.classList.remove('in'); this.msgUntil = 0; }
    const c = clock < -3 ? '' : clock < 0 ? String(Math.ceil(-clock)) : clock < 0.9 ? 'GO!' : '';
    if (c !== this.lastCount) { this.lastCount = c; k.count.textContent = c; k.count.classList.remove('in'); if (c) { void k.count.offsetWidth; k.count.classList.add('in'); } }
    // On a sprint both end with the boat being put back, so the seconds count down.
    const back = e.leg?.left != null ? `  ${Math.max(1, Math.ceil(e.leg.left))}` : '';
    setText(k.warn, e.leg?.missed ? `CHECKPOINT MISSED${back}` : e.wrongWay > 0.8 ? `WRONG WAY${back}` : '');
    this._route(); this._sky(); this._rival(); this._traffic(); this._toy(); this._drawMap();
  }

  _drawMap() {
    const c = this.map;
    c.clearRect(0, 0, 200, 200);
    c.lineJoin = 'round';
    if (!this.race.track.open) { this._mapBody(c); return; }
    const p = this.race.track.at(this.e.boat.loc.s + NEARBY * 0.22, 0, (this.eyeAt ||= {}));
    c.save(); c.beginPath(); c.arc(100, 100, 98, 0, 7); c.fillStyle = 'rgba(3,12,34,.5)'; c.fill(); c.clip();
    c.translate(100 - this.mx(p.x), 100 - this.mz(p.z)); this._mapBody(c); c.restore();
    c.beginPath(); c.arc(100, 100, 98, 0, 7); c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,.5)'; c.stroke();
  }
  _mapBody(c) {
    const t = this.race.track, { x: hx, z: hz } = this.e.boat, near = (x, z) => !t.open || (Math.abs(x - hx) < NEARBY && Math.abs(z - hz) < NEARBY), at = this.e.boat.loc.s;
    // By distance along the course: other stretches that happen to pass by here would only confuse.
    const line = t.open ? this.paths.filter((p) => p.e > at - NEARBY && p.s < at + NEARBY) : this.paths;
    c.lineCap = t.open ? 'round' : 'butt';
    c.strokeStyle = 'rgba(3,10,28,.65)'; c.lineWidth = 13; for (const p of line) c.stroke(p);
    c.strokeStyle = t.open ? '#d9dde3' : 'rgba(255,255,255,.85)'; c.lineWidth = 5; for (const p of line) c.stroke(p);
    c.lineCap = 'butt';
    c.strokeStyle = '#4dffa0'; c.lineWidth = 3; for (const side of this.seen.values()) c.stroke(side);
    // Waterfalls: a pale bar across the course at the lip.
    for (const f of t.falls) { const a = t.at(f.s0, 0), l = 9; c.strokeStyle = '#4fd2ff'; c.lineWidth = 4; c.beginPath(); c.moveTo(this.mx(a.x) - a.tz * l, this.mz(a.z) + a.tx * l); c.lineTo(this.mx(a.x) + a.tz * l, this.mz(a.z) - a.tx * l); c.stroke(); }
    for (const p of this.race.toys.pools) { c.strokeStyle = '#7af0ff'; c.lineWidth = 2.5; c.beginPath(); for (let i = 0; i <= 26; i++) { const a = i * 0.42 - p.spin * this.race.time * 2.5, r = 1 + i * 0.3; c[i ? 'lineTo' : 'moveTo'](this.mx(p.x) + Math.cos(p.spin * a) * r, this.mz(p.z) + Math.sin(p.spin * a) * r); } c.stroke(); }
    for (const m of this.race.toys.machines) {
      const on = m.phase === 'pulse', dim = m.phase === 'quiet' || (m.phase === 'tell' && Math.floor(this.race.time * 5) % 2); c.strokeStyle = on ? '#35f0ff' : '#ffb01f'; c.globalAlpha = dim ? 0.45 : 1; c.lineWidth = 3;
      for (const u of [-m.long * 0.6, 0, m.long * 0.6]) { const x = m.x + m.tx * u, z = m.z + m.tz * u; c.beginPath(); c.moveTo(this.mx(x) - m.tz * 7, this.mz(z) + m.tx * 7); c.lineTo(this.mx(x) + m.tz * 7, this.mz(z) - m.tx * 7); c.stroke(); } c.globalAlpha = 1;
    }
    for (const o of this.race.drama.keys) if (o.active) { c.fillStyle = '#2dff7a'; c.fillRect(this.mx(o.x) - 4, this.mz(o.z) - 4, 8, 8); }
    if (t.open) for (const [i, g] of t.gates.entries()) if (Math.abs(g - at) < NEARBY) {       // the next checkpoint stands out, the finish is white
      const a = t.at(g, 0), w = t.half * this.scale + 3, { leg } = this.e; c.strokeStyle = i === leg.next ? (leg.missed ? '#ff4b3a' : '#ffd257') : i < leg.next ? '#1fae8f' : '#fff'; c.lineWidth = i === t.gates.length - 1 ? 7 : i === leg.next ? 5 : 3;
      c.beginPath(); c.moveTo(this.mx(a.x) - a.tz * w, this.mz(a.z) + a.tx * w); c.lineTo(this.mx(a.x) + a.tz * w, this.mz(a.z) - a.tx * w); c.stroke();
    }
    const o0 = t.at(0, 0); c.fillStyle = '#ff6a1a'; c.fillRect(this.mx(o0.x) - 4, this.mz(o0.z) - 4, 8, 8);
    for (const p of this.race.pickups.list) if (p.active && near(p.x, p.z)) { const r = p.tier === 'red' ? 3.5 : 2; c.fillStyle = PICKUP[p.tier]; c.fillRect(this.mx(p.x) - r, this.mz(p.z) - r, r * 2, r * 2); }
    // Rings still to come this time round, the next one big.
    if (this.race.rings) for (const [i, o] of this.race.rings.ahead(this.e).entries()) { c.beginPath(); c.arc(this.mx(o.x), this.mz(o.z), i ? 2.6 : 7, 0, 7); c.lineWidth = i ? 1.5 : 3.5; c.strokeStyle = RING_COLOR[o.kind]; c.stroke(); }
    for (const v of this.race.chaos.live) if (Math.floor(this.race.time * 5) % 2 && (v.behavior !== 'breach' || v.warn > 0.1)) { const p = v.behavior === 'breach' ? t.at(v.s, 0) : v; c.fillStyle = TRAFFIC[v.type]; c.beginPath(); c.moveTo(this.mx(p.x), this.mz(p.z) - 8); c.lineTo(this.mx(p.x) + 8, this.mz(p.z)); c.lineTo(this.mx(p.x), this.mz(p.z) + 8); c.lineTo(this.mx(p.x) - 8, this.mz(p.z)); c.fill(); }
    const g = this.race.trial?.ghost && this.race.clock > 0 && this.race.trial.ghost.at(this.race.clock, (this.ghostAt ||= {}));
    if (g && g.on > 0) { c.globalAlpha = g.on; c.beginPath(); c.arc(this.mx(g.x), this.mz(g.z), 7, 0, 7); c.fillStyle = 'rgba(140,230,255,.45)'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#a9f0ff'; c.stroke(); c.globalAlpha = 1; }
    for (let i = this.race.order.length - 1; i >= 0; i--) {
      const e = this.race.order[i], me = e === this.e;
      if (e.rival) { const x = this.mx(e.boat.x), y = this.mz(e.boat.z), r = 9; c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.fillStyle = e.rival.boat.colors.accent; c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#fff'; c.stroke(); continue; }
      c.beginPath(); c.arc(this.mx(e.boat.x), this.mz(e.boat.z), me ? 9 : e.player >= 0 ? 7 : 5, 0, 7);
      c.fillStyle = e.player >= 0 ? playerColor(e.player) : '#8fa3bd'; c.fill();
      c.lineWidth = me ? 3 : 1.5; c.strokeStyle = me ? '#fff' : '#06122a'; c.stroke();
    }
  }

  dispose() { this.el.remove(); }
}
