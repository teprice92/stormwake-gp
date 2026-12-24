import { clamp, fmtTime, ordinal } from './util.js';
import { RING_COLOR } from './rings.js';

const PCOL = ['#ff7a2b', '#2fd4ff', '#b7ff3c', '#ff5fc4'];
const PICKUP = { blue: '#1f8bff', red: '#ff2a2a' };       // on the map
const TRAFFIC = { police: '#5b8cff', tour: '#ffc24a', creature: '#ff5a3c' };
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
      <div class="speedlines"></div><div class="vignette"></div>
      <div class="h-pos"><b data-k="pos"></b><sup data-k="ord"></sup><i data-k="of"></i></div>
      ${solo ? '' : `<div class="h-tag">P${entry.player + 1}</div>`}
      <div class="h-lap"><span>LAP</span><b data-k="lap"></b><em data-k="time"></em><small data-k="best"></small><small class="h-eyes" data-k="eyes"></small></div>
      ${race.rings ? '<div class="h-rings"><b data-k="pts"></b><span>PTS</span><em data-k="streak"></em></div>' : ''}
      <canvas class="h-map" width="200" height="200"></canvas>
      <div class="h-speed"><div><b data-k="mph"></b><span>MPH</span></div>
        <div class="h-boost" data-k="meter"><i data-k="bar"></i><u></u></div><span class="h-bl" data-k="bl">BOOST</span></div>
      <div class="h-draft" data-k="draft"><b>SLIPSTREAM</b><i><u data-k="pull"></u></i></div>
      <div class="h-traffic" data-k="traffic"><b data-k="who"></b><span data-k="where"></span></div>
      <div class="h-msg" data-k="msg" aria-live="polite"></div><div class="h-pops" data-k="pops"></div>
      <div class="h-count" data-k="count"></div><div class="h-warn" data-k="warn"></div>`;
    this.k = {};
    el.querySelectorAll('[data-k]').forEach((n) => { this.k[n.dataset.k] = n; });
    this.lines = el.querySelector('.speedlines');
    this.map = el.querySelector('canvas').getContext('2d');
    this._mapPath(race.track); this.seen = new Map();
    root.append(el);
    this.msgUntil = 0; this.lastCount = '';
  }

  place(rect) { placeRect(this.el, rect); }
  /** Make room for the on-screen controls: map to the top, speed and boost to the middle. */
  touch(on) { setClass(this.el, 'touch', on); }

  _mapPath(t) {
    const b = t.bounds, s = 172 / Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
    this.mx = (x) => 100 + (x - b.cx) * s; this.mz = (z) => 100 + (z - b.cz) * s;
    this.path = new Path2D();
    for (let i = 0; i < t.n; i += 3) this.path[i ? 'lineTo' : 'moveTo'](this.mx(t.x[i]), this.mz(t.z[i]));
    this.path.closePath();
  }

  /** A hidden path goes on the map once somebody has been down it. */
  _sidePath(c) {
    const t = this.race.track, p = {}, path = new Path2D();
    for (let s = c.s0; s <= c.s1; s += 6) { t.at(s, c.side * c.centre(s), p); path[s === c.s0 ? 'moveTo' : 'lineTo'](this.mx(p.x), this.mz(p.z)); }
    return path;
  }

  message(text, sub = '', dur = 1.9) {
    const m = this.k.msg; m.innerHTML = '';
    const b = document.createElement('b'); b.textContent = text; m.append(b);
    if (sub) { const s = document.createElement('span'); s.textContent = sub; m.append(s); }
    m.classList.remove('in'); void m.offsetWidth; m.classList.add('in');
    this.msgUntil = this.race.time + dur;
  }

  pop(text, kind = '') {
    const p = document.createElement('div'); p.textContent = text; p.className = kind;
    this.k.pops.append(p);
    while (this.k.pops.children.length > 3) this.k.pops.firstChild.remove();
    setTimeout(() => p.remove(), 1300);
  }

  /** Something is coming through: say what and from where until it is out of the way. */
  warn(v) { this.visitor = v; this.k.traffic.dataset.kind = v.type; setText(this.k.who, v.name); }
  _traffic() {
    const v = this.visitor; if (!v) return;
    const L = this.race.track.length, b = this.e.boat; let d = v.loc.s - b.loc.s; if (d > L / 2) d -= L; else if (d < -L / 2) d += L;
    const chase = v.behavior === 'pursue', over = !v.active || this.e.finishTime !== null || (chase ? d > 14 || d < -190 : d < -4 || d > 350);
    setClass(this.k.traffic, 'on', !over); if (over) { this.visitor = null; return; }
    const side = (v.hold ?? v.lat) < b.loc.lat ? 'LEFT' : 'RIGHT';
    setText(this.k.where, chase ? `${d < -12 ? 'BEHIND YOU, ' : ''}PASSING ${side}` : `${v.behavior === 'breach' ? 'BREACHING' : 'CROSSING'} AHEAD  ${Math.max(0, Math.round(d / 10) * 10)} M`);
  }

  /** Kick the meter so a pickup registers without looking for the number. */
  _gain() { const c = this.k.meter.classList; c.remove('got'); void this.k.meter.offsetWidth; c.add('got'); }

  event(ev) {
    switch (ev.type) {
      case 'pickup': this._gain(); return this.pop(ev.amount > 0.005 ? `BOOST  +${Math.round(ev.amount * 100)}%` : 'BOOST FULL', ev.tier);
      case 'land': return ev.fall > 12 && this.pop(`${Math.round(ev.fall)} M DROP`);
      case 'activate': return this.pop('GATE OPEN', 'green');
      case 'traffic': return this.pop(`${ev.name.toUpperCase()}!`, 'red');
      case 'smash': return this.pop('SMASH!', 'red');
      case 'eye': return ev.fresh ? this.message(ev.count === ev.total ? 'ALL STORM EYES' : 'STORM EYE', `${ev.count} OF ${ev.total}`, 1.6) : this.pop('STORM EYE  FOUND BEFORE');
      case 'launch': return this.message('ROCKET START', '', 1.3);
      case 'checkpoint': return this.message('CHECKPOINT', ev.split > 0.005 ? `+${ev.split.toFixed(2)}` : 'FASTEST', 1.1);
      case 'lap': return this.message(ev.last ? 'FINAL LAP' : `LAP ${ev.lap}`, `${fmtTime(ev.time)}${ev.best ? '  BEST' : ''}`);
      case 'ring': return this.pop(`${ev.hidden ? 'HIDDEN ' : ev.raised ? 'HIGH ' : ''}RING  +${ev.gained}${ev.centred ? '  CENTRED' : ''}`, 'ring');
      case 'ringMiss': return this.pop(`${ev.hidden ? 'HIDDEN RING' : ev.raised ? 'HIGH RING' : 'RING'} MISSED${ev.lost > 1 ? `  STREAK OF ${ev.lost} LOST` : ''}`, 'miss');
      case 'finish': if (this.race.rings) return this.message(`${this.e.ring.points.toLocaleString('en')} PTS`, `FINISHED  ${fmtTime(this.e.finishTime)}`, 1e9);
        return this.message(`${ev.rank}${ordinal(ev.rank)}`, `FINISHED  ${fmtTime(this.e.finishTime)}`, 1e9);
    }
  }

  update() {
    const { e, race, k } = this, b = e.boat, clock = race.clock;
    const place = race.rings ? e.place : e.position;           // by points in Ring Master
    setText(k.pos, String(place)); setText(k.ord, ordinal(place)); setText(k.of, `/${race.entries.length}`);
    setText(k.lap, `${Math.min(e.lap, race.laps)}/${race.laps}`);
    setText(k.time, fmtTime(e.finishTime ?? Math.max(0, clock)));
    setText(k.best, Number.isFinite(e.bestLap) ? `BEST ${fmtTime(e.bestLap)}` : '');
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
    this.lines.style.opacity = (sl * 0.35 + (b.boosting ? 0.45 : 0) + 0.3 * b.draft + (b.plunge ? 0.5 : 0)).toFixed(2);
    if (this.msgUntil && race.time > this.msgUntil) { k.msg.classList.remove('in'); this.msgUntil = 0; }
    const c = clock < -3 ? '' : clock < 0 ? String(Math.ceil(-clock)) : clock < 0.9 ? 'GO!' : '';
    if (c !== this.lastCount) { this.lastCount = c; k.count.textContent = c; k.count.classList.remove('in'); if (c) { void k.count.offsetWidth; k.count.classList.add('in'); } }
    setText(k.warn, e.wrongWay > 0.8 ? 'WRONG WAY' : '');
    this._traffic(); this._drawMap();
  }

  _drawMap() {
    const c = this.map;
    c.clearRect(0, 0, 200, 200);
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(3,10,28,.65)'; c.lineWidth = 13; c.stroke(this.path);
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 5; c.stroke(this.path);
    const t = this.race.track;
    c.strokeStyle = '#4dffa0'; c.lineWidth = 3; for (const line of this.seen.values()) c.stroke(line);
    // Waterfalls: a pale bar across the course at the lip.
    for (const f of t.falls) { const a = t.at(f.s0, 0), l = 9; c.strokeStyle = '#4fd2ff'; c.lineWidth = 4; c.beginPath(); c.moveTo(this.mx(a.x) - a.tz * l, this.mz(a.z) + a.tx * l); c.lineTo(this.mx(a.x) + a.tz * l, this.mz(a.z) - a.tx * l); c.stroke(); }
    for (const o of this.race.drama.keys) if (o.active) { c.fillStyle = '#2dff7a'; c.fillRect(this.mx(o.x) - 4, this.mz(o.z) - 4, 8, 8); }
    c.fillStyle = '#ff6a1a'; c.fillRect(this.mx(t.x[0]) - 4, this.mz(t.z[0]) - 4, 8, 8);
    for (const p of this.race.pickups.list) if (p.active) { const r = p.tier === 'red' ? 3.5 : 2; c.fillStyle = PICKUP[p.tier]; c.fillRect(this.mx(p.x) - r, this.mz(p.z) - r, r * 2, r * 2); }
    // Rings still to come this time round, the next one big.
    if (this.race.rings) for (const [i, o] of this.race.rings.ahead(this.e).entries()) { c.beginPath(); c.arc(this.mx(o.x), this.mz(o.z), i ? 2.6 : 7, 0, 7); c.lineWidth = i ? 1.5 : 3.5; c.strokeStyle = RING_COLOR[o.kind]; c.stroke(); }
    for (const v of this.race.chaos.live) if (Math.floor(this.race.time * 5) % 2 && (v.behavior !== 'breach' || v.warn > 0.1)) { const p = v.behavior === 'breach' ? t.at(v.s, 0) : v; c.fillStyle = TRAFFIC[v.type]; c.beginPath(); c.moveTo(this.mx(p.x), this.mz(p.z) - 8); c.lineTo(this.mx(p.x) + 8, this.mz(p.z)); c.lineTo(this.mx(p.x), this.mz(p.z) + 8); c.lineTo(this.mx(p.x) - 8, this.mz(p.z)); c.fill(); }
    for (let i = this.race.order.length - 1; i >= 0; i--) {
      const e = this.race.order[i], me = e === this.e;
      c.beginPath(); c.arc(this.mx(e.boat.x), this.mz(e.boat.z), me ? 9 : e.player >= 0 ? 7 : 5, 0, 7);
      c.fillStyle = e.player >= 0 ? playerColor(e.player) : '#8fa3bd'; c.fill();
      c.lineWidth = me ? 3 : 1.5; c.strokeStyle = me ? '#fff' : '#06122a'; c.stroke();
    }
  }

  dispose() { this.el.remove(); }
}
