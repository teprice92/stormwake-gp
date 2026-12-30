import { Track } from './track.js';
import { fmtTime, num } from './util.js';
import { playerColor } from './hud.js';
import { VERSION } from './version.js';
import { LEVELS } from './difficulty.js';
import { eyeCount } from './finds.js';
import { hasRings, ringMode } from './rings.js';
import { painted, skinsOf } from './unlocks.js';
import { liverySwatch } from './boatLivery.js';
import { MEDALS, MEDAL_COLOR, fmtGap, fmtMs } from './trial.js';
import { styleOf } from './boatLook.js';
import { phaseName } from './weather.js';
import { countsFor } from './rivals.js';
import { toyNames } from './waterToys.js';
import { emblem } from './rivalView.js';
import { isSprint } from './sprint.js';

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const btn = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; };

/** A sprint for a track card: from left to right, whichever way it really runs, with a chequered end. */
const runs = new WeakMap();             // sprints never change, and a long one takes a moment to lay out
const runOf = (def) => { if (!runs.has(def)) runs.set(def, new Track(def)); return runs.get(def); };
const kmOf = (def) => `${(runOf(def).length / 1000).toFixed(1)} KM`;
function sprintSvg(def) {
  const t = runOf(def), a = t.at(0), z = t.at(t.length), turn = -Math.atan2(z.z - a.z, z.x - a.x), cs = Math.cos(turn), sn = Math.sin(turn), at = (s) => { const p = t.at(s); return [(p.x - a.x) * cs - (p.z - a.z) * sn, (p.x - a.x) * sn + (p.z - a.z) * cs]; };
  const pts = []; for (let s = 0; s <= t.length; s += 12) pts.push(at(s)); pts.push(at(t.length));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, u = w / 100;       // everything drawn is a share of the length
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), add = (name, o) => { const n = document.createElementNS(s.namespaceURI, name); for (const k in o) n.setAttribute(k, o[k]); s.append(n); return n; };
  s.setAttribute('viewBox', `${x0 - 7 * u} ${y0 - 7 * u} ${w + 14 * u} ${h + 14 * u}`); s.setAttribute('aria-hidden', 'true');
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(0)} ${p[1].toFixed(0)}`).join('');
  for (const [wide, color] of [[7, 'rgba(3,10,28,.45)'], [2.8, '#fff']]) add('path', { d, fill: 'none', stroke: color, 'stroke-width': wide * u, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
  for (const f of t.falls) { const p = at(f.s0), q = at(f.s0 + 2), k = 6 * u / (Math.hypot(q[0] - p[0], q[1] - p[1]) || 1), x = (q[1] - p[1]) * k, y = (q[0] - p[0]) * k; add('path', { d: `M${p[0] - x} ${p[1] + y}L${p[0] + x} ${p[1] - y}`, stroke: '#36c8ff', 'stroke-width': 2.6 * u }); }
  for (const g of t.gates.slice(0, -1)) { const p = at(g); add('circle', { cx: p[0], cy: p[1], r: (t.gates.length > 14 ? 1.5 : 1.9) * u, fill: '#28f0c0', stroke: '#03222b', 'stroke-width': 0.7 * u }); }
  const [sx, sy] = pts[0], [fx, fy] = pts[pts.length - 1]; add('circle', { cx: sx, cy: sy, r: 3.4 * u, fill: '#ff6a1a' });
  for (let i = 0; i < 9; i++) add('rect', { x: fx + ((i % 3) - 1.5) * 2.7 * u, y: fy + (Math.floor(i / 3) - 1.5) * 2.7 * u, width: 2.75 * u, height: 2.75 * u, fill: i % 2 ? '#fff' : '#0a0f18' });
  return s;
}
function trackSvg(def) {
  if (isSprint(def)) return sprintSvg(def);
  const t = new Track(def), b = t.bounds, w = b.maxX - b.minX, h = b.maxZ - b.minZ, pad = 45;
  let d = '';
  for (let i = 0; i < t.n; i += 4) d += `${i ? 'L' : 'M'}${t.x[i].toFixed(0)} ${t.z[i].toFixed(0)}`;
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', `${b.minX - pad} ${b.minZ - pad} ${w + pad * 2} ${h + pad * 2}`); s.setAttribute('aria-hidden', 'true');
  const path = (width, color) => { const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', `${d}Z`); p.setAttribute('fill', 'none'); p.setAttribute('stroke', color); p.setAttribute('stroke-width', width); p.setAttribute('stroke-linejoin', 'round'); s.append(p); };
  path(46, 'rgba(3,10,28,.45)'); path(20, '#fff');
  for (const f of t.falls) {                         // waterfalls: a bar across the course
    const a = t.at(f.s0, 0), l = 34, n = document.createElementNS(s.namespaceURI, 'path'); n.setAttribute('d', `M${a.x - a.tz * l} ${a.z + a.tx * l}L${a.x + a.tz * l} ${a.z - a.tx * l}`);
    n.setAttribute('stroke', '#36c8ff'); n.setAttribute('stroke-width', 17); s.append(n);
  }
  const c = document.createElementNS(s.namespaceURI, 'circle'); c.setAttribute('cx', t.x[0]); c.setAttribute('cy', t.z[0]); c.setAttribute('r', 22); c.setAttribute('fill', '#ff6a1a'); s.append(c);
  return s;
}

/** All menu screens. The game owns the state; this draws it and reports choices. */
export class Menu {
  constructor(root, game) { this.root = root; this.game = game; this.rows = []; this.r = 0; this.c = 0; this.name = null; }

  _screen(name, ...nodes) {
    this.name = name; this.sizer?.disconnect(); this.sizer = null; this.move = this.ask = this.leave = null; this.rows = []; this.r = this.c = 0;
    const s = el('section', `screen ${name}`); s.append(...nodes);
    this.root.replaceChildren(s); this.root.hidden = false;
    return s;
  }
  hide() { this.name = this.leave = null; this.sizer?.disconnect(); this.sizer = null; this.root.replaceChildren(); this.root.hidden = true; }

  _grid(rows, r = 0, c = 0) {
    this.rows = rows;
    rows.forEach((row, i) => row.forEach((b, j) => {
      // Only a mouse that really moves takes the cursor. Browsers also send events when the page scrolls or redraws under a
      // resting mouse. Buttons that act on being selected (tracks, rules) never react to hovering: they need a click.
      if (!b.onselectitem) b.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) this._select(i, j); });
      b.addEventListener('focus', () => { if (b.matches(':focus-visible')) this._select(i, j); });
    }));
    this._select(r, c);
  }
  _select(r, c) {
    if (!this.rows.length) return;
    this.r = Math.max(0, Math.min(this.rows.length - 1, r));
    this.c = Math.max(0, Math.min(this.rows[this.r].length - 1, c));
    this.rows.flat().forEach((b) => b.classList.remove('sel'));
    const b = this.rows[this.r][this.c];
    b.classList.add('sel'); b.onselectitem?.();
    b.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  /** Short screens lay a list out in two columns, filled downwards. Left and right then cross between them. */
  _sideways(a, box, half, n) {
    if ((a !== 'left' && a !== 'right') || this.r >= n || getComputedStyle(box).gridAutoFlow !== 'column') return false;
    let to = this.r + (a === 'left' ? -half : half);
    if (to >= n && Math.floor(this.r / half) < Math.floor((n - 1) / half)) to = n - 1;     // the next column is shorter
    if (to >= 0 && to < n) { this._select(to, 0); this.game.audio.play('move'); }
    return true;
  }

  nav(a) {
    const { audio } = this.game;
    if (this.move?.(a)) return;
    if (a === 'ok') { const b = this.rows[this.r]?.[this.c]; if (b) { audio.play('ok'); b.click(); } return; }
    let { r, c } = this;
    if (a === 'up') r--; else if (a === 'down') r++; else if (a === 'left') c--; else if (a === 'right') c++; else return;
    if (r !== this.r) { if (r < 0 || r >= this.rows.length) return; c = this.rows[r].findIndex((b) => b.classList.contains('on')); if (c < 0) c = 0; }
    const pr = this.r, pc = this.c;
    this._select(r, c);
    if (pr !== this.r || pc !== this.c) audio.play('move');
  }

  _gfx(cls) { const g = this.game; this.gfx = btn(cls, `GRAPHICS: ${g.qualityLabel}`, () => g.cycleQuality()); return this.gfx; }
  _crash(cls) { const g = this.game; if (cls === 'btn' && g.race?.trial) return null; this.crs = btn(cls, '', () => g.toggleCrashes()); this.crs.textContent = this._crashText(); return this.crs; }
  _crashText() { return `CRASHES: ${this.game.crashes ? 'ON' : 'OFF'}`; }
  crashesChanged() { if (this.crs?.isConnected) this.crs.textContent = this._crashText(); }
  qualityChanged() { if (this.gfx?.isConnected) this.gfx.textContent = `GRAPHICS: ${this.game.qualityLabel}`; }

  soundChanged() { if (this.snd?.isConnected) this.snd.textContent = `SOUND: ${this.game.audio.muted ? 'OFF' : 'ON'}${this._key('M')}`; }
  /** A key hint for a button's label, left out on phones and tablets. */
  _key(k) { return this.game.touch.likely ? '' : ` (${k})`; }
  touchChanged() { if (this.tch?.isConnected) this.tch.textContent = `TOUCH CONTROLS: ${this.game.touch.mode.toUpperCase()}`; }
  /** Volume row: left and right step it, OK steps up and wraps, a mouse or finger drags it. */
  _slider(label, bus) {
    const { audio } = this.game, b = btn('btn slider', ''), bar = el('span', 'bar'), fill = el('i'), val = el('em');
    bar.append(fill); b.append(el('span', '', label), bar, val);
    b.setAttribute('role', 'slider'); b.setAttribute('aria-label', `${label} volume`); b.setAttribute('aria-valuemin', 0); b.setAttribute('aria-valuemax', 10);
    const show = () => { const v = audio.volume[bus]; fill.style.width = `${v * 10}%`; val.textContent = v || 'OFF'; b.setAttribute('aria-valuenow', v); };
    b.step = (v) => { const old = audio.volume[bus]; audio.setVolume(bus, v); show(); if (audio.volume[bus] !== old) audio.sample(bus); };
    const drag = (e) => { const r = bar.getBoundingClientRect(); b.step(((e.clientX - r.left) / r.width) * 10); };
    b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); this._select(this.rows.findIndex((r) => r[0] === b), 0); drag(e); });
    b.addEventListener('pointermove', (e) => { if (b.hasPointerCapture(e.pointerId)) drag(e); });
    b.addEventListener('click', (e) => { if (!e.detail) b.step((audio.volume[bus] + 1) % 11); });     // detail 0: keyboard or gamepad
    b.nudge = (d) => b.step(audio.volume[bus] + d);
    show();
    return b;
  }

  /** Null where the browser has no fullscreen, so there is never a dead button. */
  _full(cls) { this.fs = this.game.fullscreen.supported ? btn(cls, '', () => this.game.toggleFullscreen()) : null; this.fullscreenChanged(); return this.fs; }
  fullscreenChanged(refused = false) {
    if (!this.fs) return;
    const { on } = this.game.fullscreen;
    this.fs.textContent = refused ? (this.game.touch.likely ? 'FULLSCREEN REFUSED' : 'PRESS F ON THE KEYBOARD') : `${on ? 'EXIT ' : ''}FULLSCREEN${this._key('F')}`;
  }

  /** Install button or iOS hint. It can come and go while the title is up, so it stays last in its row. */
  _install() { this.inst = btn('chip install', '', () => this.game.install.act()); return this.inst; }
  installChanged() {
    if (this.name !== 'title') return;
    const { mode } = this.game.install, row = this.extras.filter((b) => b !== this.inst);
    this.inst.hidden = !mode;
    this.inst.textContent = mode === 'ios' ? 'To install: Share, then Add to Home Screen  ✕' : 'INSTALL APP';
    this.inst.classList.toggle('note', mode === 'ios');
    if (mode === 'ios') this.inst.setAttribute('aria-label', 'To install, tap Share, then Add to Home Screen. Activate to dismiss.'); else this.inst.removeAttribute('aria-label');
    this.rows[this.rows.length - 1] = mode ? [...row, this.inst] : row;
    this._select(this.r, this.c);
  }

  title() {
    const g = this.game, logo = el('img', 'logo'); logo.alt = 'Stormwake GP';
    // Logo ships as base64 text (assets/logo.b64.txt) so it survives text-only tooling.
    fetch('assets/logo.b64.txt').then((r) => r.text()).then((t) => { logo.src = 'data:image/webp;base64,' + t.trim(); })
      .catch(() => { logo.src = 'assets/logo.webp'; });
    const list = el('nav', 'choices');
    const opts = [['1 PLAYER', 'Race the fleet'], ['2 PLAYERS', 'Split-screen'], ['3 PLAYERS', 'Needs a gamepad'], ['4 PLAYERS', 'Needs two gamepads']];
    const bs = opts.map(([a, b], i) => { const x = btn('choice', '', () => g.choosePlayers(i + 1)); x.append(el('b', '', a), el('span', '', b)); return x; });
    if (g.trials) { const x = btn('choice', '', () => g.chooseTrial()); x.append(el('b', '', 'TIME TRIAL'), el('span', '', 'You, the clock and your ghost')); bs.push(x); }
    list.append(...bs);
    const keys = el('div', 'keys');
    const kb = [['P1', 'W A S D', 'SHIFT boost   E jump'], ['P2', 'ARROW KEYS', 'ENTER boost   . jump']], pad = ['PAD', 'RT / LT + STICK', 'X or RB boost   LB jump'];
    const help = g.touch.offered ? [['TOUCH', 'LEFT THUMB steers', 'RIGHT THUMB gas, brake, boost, jump'], null, pad, null]
      : [...kb, pad, ['KEYS', g.fullscreen.supported ? 'P pause   M mute   F fullscreen' : 'P pause   M mute', '']];
    [...help, ['BOOST', 'BLUE CANISTERS ON THE LINE', 'BIG RED ONES OFF IT']].forEach((row, i) => {
      if (!row) return;
      const [p, m, b] = row;
      const k = el('div'); k.style.setProperty('--p', ['#ff7a2b', '#2fd4ff', '#c9d6ea', '#c9d6ea', '#d4ff4a'][i]); k.append(el('b', '', p), el('span', '', m), el('span', '', b)); keys.append(k);
    });
    const extra = el('div', 'extras'), more = [g.unlocks.any && btn('chip', 'PAINT SHOP', () => g.toGarage()), btn('chip', 'TRACK EDITOR', () => g.toEditor()), btn('chip', 'SOUND', () => this.sound(() => this.title())), this._crash('chip'), this._gfx('chip'), this._full('chip'), this._install()].filter(Boolean);
    extra.append(...more);
    // Shipped courses only, so the goal doesn't move when somebody saves a track.
    const { total: all, collected: got, balance, any } = g.unlocks;
    this._screen('title', logo, list, extra, keys, el('div', 'version', `v${VERSION}`));
    if (all) this.root.firstChild.append(el('div', 'eyes-total', `STORM EYES ${got}/${all}${any ? `, ${balance} TO SPEND` : ''}`));
    if (g.rivals.any) this.root.firstChild.append(el('div', 'rivals-total', `RIVALS BEATEN ${g.rivals.won}/${g.rivals.list.length}`));
    this._grid([...bs.map((b) => [b]), more], g.trial ? bs.length - 1 : Math.max(0, g.players - 1));
    this.move = (a) => this._sideways(a, list, 2, bs.length);
    this.extras = more; this.installChanged();
  }

  /** `cursor` is the footer button to stay on, for actions that redraw this screen, or 'tab' for the tabs.
   *  Circuits and sprints each have a tab with cards of their own, so that neither list crowds out the other. */
  tracks(cursor = null) {
    const g = this.game, { trial } = g, grid = el('div', 'cards'), pick = el('p', 'pick-line'), list = g.trackList();
    const sprints = !!list[g.trackIndex]?.sprint, ids = [...list.keys()].filter((i) => !!list[i].sprint === sprints), tabbed = list.some((t) => t.sprint), top = tabbed ? 1 : 0;
    grid.tabIndex = -1;
    const hazards = (def) => { return toyNames(!trial && g.content.toys?.(def, g.rules.mode)).map((t) => el('em', 'sky', t)); };
    // Who is waiting there, and what it takes. Under rules that don't count, it stays home.
    const boss = (def) => {
      const r = !trial && g.content.tracks.includes(def) && g.rivals.home(def); if (!r) return [];
      const n = el('em', `boss${countsFor(g.rules) ? '' : ' out'}`); n.style.setProperty('--r', r.boat.colors.accent);
      n.append(emblem(r), !countsFor(g.rules) ? `${r.name.toUpperCase()} SITS THIS ONE OUT` : g.rivals.has(r) ? `${r.name.toUpperCase()} BEATEN` : `BEAT ${r.name.toUpperCase()}, WIN THE ${r.boat.name.toUpperCase()}`); return [n];
    };
    let edit = null;
    const show = (i) => {                                    // the one place that marks the chosen track
      cards.forEach((c, j) => { c.classList.toggle('on', ids[j] === i); c.setAttribute('aria-pressed', String(ids[j] === i)); });
      const t = list[i];
      if (edit) { edit.textContent = t.sprint ? 'EDITOR: CIRCUITS ONLY' : 'EDIT THIS TRACK'; edit.classList.toggle('off', !!t.sprint); edit.setAttribute('aria-disabled', String(!!t.sprint)); }
      if (trial) goals(t.def);
      const eyes = eyeCount(t.def), sky = trial ? 'ALWAYS CALM' : g.content.forecast && phaseName(g.content.forecast(t.def).peak);
      pick.replaceChildren(el('b', '', t.def.name), ...(eyes && !t.random ? [el('em', '', `STORM EYES ${g.finds.of(t.def).length}/${eyes}`)] : []), ...(sky && g.content.weather ? [el('em', 'sky', `FORECAST ${sky}`)] : []), ...boss(t.def), ...hazards(t.def), ...(t.sprint ? [el('em', 'run-tag', `${kmOf(t.def)}, ${runOf(t.def).gates.length - 1} CHECKPOINTS`)] : []), el('span', '', t.random ? `A new generated course. ${g.touch.likely ? 'Tap REROLL RANDOM for another.' : 'Press R to reroll.'}` : t.def.description || ''));
    };
    const cards = ids.map((i, j) => {
      const t = list[i];
      const c = btn('card', '');
      const th = t.def.theme || {};
      const css = (v, d) => (typeof v === 'string' ? v : d);
      const art = el('div', 'art'); art.style.background = `linear-gradient(${css(th.sky, '#4a86c8')}, ${css(th.fog, '#bcd6e6')} 55%, ${css(th.water, '#0e6c86')} 56%)`;
      try { art.append(trackSvg(t.def)); } catch (e) { console.warn(`[stormwake] no preview for ${t.def.id}`, e); }
      if (t.custom) art.append(el('span', 'badge custom', 'CUSTOM'));
      if (t.random) art.append(el('span', 'badge', 'RANDOM'));
      if (t.sprint) art.append(el('span', 'badge run', kmOf(t.def)));
      const eyes = t.random ? 0 : eyeCount(t.def);
      if (eyes) { const got = g.finds.of(t.def).length, n = el('span', `eyes${got === eyes ? ' all' : ''}`, `${got}/${eyes}`); n.setAttribute('aria-label', `${got} of ${eyes} storm eyes`); art.append(n); }
      const medal = trial && g.trials.best(g.courseOf(t.def))?.medal;
      if (medal) { const m = this._medal(medal); m.classList.add('on-card'); art.append(m); }
      const r = !trial && !t.custom && !t.random && g.rivals.home(t.def);
      if (r) { const n = el('span', `boss-badge${g.rivals.has(r) ? ' won' : ''}`, g.rivals.has(r) ? 'BEATEN' : r.name.toUpperCase()); n.style.setProperty('--r', r.boat.colors.accent); n.prepend(emblem(r)); n.setAttribute('aria-label', g.rivals.has(r) ? `Rival ${r.name}, beaten` : `Rival: ${r.name}`); art.append(n); }
      c.append(art, el('b', '', t.def.name));
      c.onselectitem = () => { g.pickTrack(i); show(i); if (!trial) describe(); };
      // First click chooses, so the footer (and EDIT THIS TRACK) can act on it. A click on the chosen track goes on.
      // Enter and gamepad A arrive as clicks without a pointer, always on the chosen one.
      c.addEventListener('click', () => { if (i === g.trackIndex) g.toBoats(); else { g.audio.play('move'); this._select(top, j); } });
      return c;
    });
    grid.append(...cards);
    // Time trial: what there is to beat here, in place of the rules and the rivals.
    const beat = el('div', 'goals');
    const goals = (def) => {
      const id = g.courseOf(def), want = g.trials.targets(id), best = g.trials.best(id), run = best && g.trials.ghost(id);
      const own = el('span', 'own'); own.append(el('b', '', best ? fmtMs(best.timeSec) : 'NO TIME YET'));
      if (best) own.append(el('em', '', `BEST, ${this._boatName(best.boatId)}${run ? '. Its ghost races you' : ''}`)); else own.append(el('em', '', `Your first ${isSprint(def) ? 'run' : 'lap'} becomes the ghost`));
      beat.replaceChildren(own, ...(want ? MEDALS.map((m) => { const x = el('span', 'goal'); x.append(this._medal(m), el('b', '', fmtMs(want[m]).slice(0, -4))); if (best && best.timeSec <= want[m]) x.classList.add('won'); return x; }) : [el('span', 'hint', 'No medal times for this track, but your best still counts')]));
    };
    const rules = el('div', 'chips'), info = el('p', 'hint');
    const chips = g.content.rules.map((r, i) => btn('chip', r.name, () => this._select(top + 1, i)));
    // Ring Master depends on the track too: without rings it is a plain race.
    const describe = () => {
      const r = g.content.rules[g.rulesIndex], def = list[g.trackIndex]?.def, P = r.scoring;
      const run = isSprint(def);
      info.textContent = `${run ? 'One run from start to finish' : `${r.laps} laps`}, ${num(r.aiCount, 0) || 'no'} AI rivals, ${num(r.boost?.speedMult, 1.4)}x boost, collisions ${r.collisions === false ? 'off' : 'on'}`
        + (!ringMode(r) ? '' : hasRings(def) ? `. Most points wins: ${P.pointsPerRing} a ring, +${P.centerBonus} through the middle, +${P.streakBonus} on a streak, +${P.raisedRingBonus} for high ones` : run ? '. Ring Master needs a circuit: here the first over the finish line wins' : '. This track has no rings, so the first over the line wins')
        + (run && countsFor(r) && g.rivals.any ? '. The named rivals stay on their home circuits' : '');
    };
    const set = (i) => {
      g.rulesIndex = i;
      chips.forEach((b, j) => { b.classList.toggle('on', i === j); b.setAttribute('aria-pressed', String(i === j)); });
      describe(); show(g.trackIndex);
    };
    chips.forEach((b, i) => { b.onselectitem = () => set(i); });
    rules.append(el('span', 'lbl', 'RULES'), ...chips, info);
    // How good the rivals are. It holds for every ruleset and is remembered.
    const rivals = el('div', 'chips'), say = el('p', 'hint');
    const levels = LEVELS.map((l, i) => btn('chip', l.name, () => this._select(top + 2, i)));
    const grade = (i, save = true) => {
      if (save) g.setDifficulty(LEVELS[i].id);
      levels.forEach((b, j) => { b.classList.toggle('on', i === j); b.setAttribute('aria-pressed', String(i === j)); });
      say.textContent = LEVELS[i].blurb;
    };
    levels.forEach((b, i) => { b.onselectitem = () => grade(i); });
    rivals.append(el('span', 'lbl', 'AI RIVALS'), ...levels, say);
    if (!trial) set(g.rulesIndex);
    grade(Math.max(0, LEVELS.findIndex((l) => l.id === g.difficulty)), false);
    const foot = el('div', 'foot');
    const back = btn('btn', 'BACK', () => g.toTitle()), next = btn('btn primary', trial ? 'CHOOSE BOAT' : 'CHOOSE BOATS', () => g.toBoats());
    const bottom = [back];
    if (g.content.randomTrack) bottom.push(btn('btn', 'REROLL RANDOM', () => g.reroll(true)));
    bottom.push(btn('btn', 'TRACK EDITOR', () => g.toEditor()), (edit = btn('btn', 'EDIT THIS TRACK', () => g.editSelected())), next);
    foot.append(...bottom);
    const tabs = !tabbed ? [] : [['CIRCUITS', false], ['SPRINTS', true]].map(([name, is]) => {
      const b = btn(`tab${is === sprints ? ' on' : ''}`, name); b.append(el('i', '', String(list.filter((t) => !!t.sprint === is).length))); b.setAttribute('aria-pressed', String(is === sprints));
      b.onselectitem = () => { if (is !== sprints) g.showTracks(is); }; b.addEventListener('click', () => { if (is !== sprints) { g.audio.play('move'); g.showTracks(is); } }); return b;
    });
    const head = el('div', 'tracks-head'); head.append(el('h1', '', trial ? 'TIME TRIAL' : 'CHOOSE YOUR WATER')); if (tabbed) { const box = el('div', 'tabs'); box.append(...tabs); head.append(box); }
    this._screen('tracks', head, grid, pick, ...(trial ? [beat] : [rules, rivals]), foot);
    show(g.trackIndex);
    const rows = [...(tabbed ? [tabs] : []), ...(trial ? [cards, bottom] : [cards, chips, levels, bottom])];
    if (cursor === 'tab') this._grid(rows, 0, sprints ? 1 : 0);
    else this._grid(rows, cursor ? rows.length - 1 : top, cursor ? Math.max(0, bottom.findIndex((b) => b.textContent === cursor)) : Math.max(0, ids.indexOf(g.trackIndex)));

    // Cards fill the space between the title and the footer. Pick the column count that shows every track as large as
    // possible; past the point where they would be unreadable, this grid alone scrolls and keeps the cursor in view.
    const fit = () => {
      const n = cards.length, W = grid.clientWidth, H = grid.clientHeight, short = innerHeight <= 480, gap = short ? 8 : 12, least = short ? 76 : 104, slim = short ? 116 : 128;
      if (!W || !H) return;
      let best = null;
      for (let cols = 1; cols <= n; cols++) {
        const w = (W - gap * (cols - 1)) / cols, rows = Math.ceil(n / cols), room = (H - gap * (rows - 1)) / rows;
        if (w < slim && cols > 1) break;
        const h = Math.min(Math.max(room, least), w * 0.95), over = rows * (h + gap) - gap > H + 1;
        const size = Math.min(w, h * 1.5) - (over ? 1e4 - cols : 0);
        if (!best || size > best.size) best = { cols, h, size };
      }
      this.cols = best.cols;
      grid.style.setProperty('--cols', best.cols); grid.style.setProperty('--h', `${Math.floor(best.h)}px`);
      grid.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
    };
    this.sizer = new ResizeObserver(fit); this.sizer.observe(grid); fit();
    // The cards wrap, so up and down move by what is on screen.
    this.move = (a) => {
      if (this.r !== top || (a !== 'up' && a !== 'down')) return false;
      const n = cards.length, row = Math.floor(this.c / this.cols), rows = Math.ceil(n / this.cols);
      if (a === 'down' && row === rows - 1) return false;     // on to the rules
      if (a === 'up' && row === 0) return !tabbed;             // on to the tabs
      this._select(top, Math.min(n - 1, this.c + (a === 'down' ? this.cols : -this.cols))); g.audio.play('move');
      return true;
    };
  }

  /** A medal: its colour, and its name for whoever can't see the colour. */
  _medal(name) { const m = el('i', 'medal', name[0].toUpperCase()); m.style.setProperty('--m', MEDAL_COLOR[name]); m.setAttribute('role', 'img'); m.setAttribute('aria-label', name); return m; }
  _boatName(id) { return this.game.rivals.boats.find((b) => b.id === id)?.name || 'retired boat'; }

  boats() {
    const g = this.game, s = this._screen('boats');
    this.panels = Array.from({ length: g.players }, (_, p) => {
      const d = el('div', 'panel'); d.style.setProperty('--p', playerColor(p));
      Object.assign(d.style, { left: `${(p / g.players) * 100}%`, width: `${100 / g.players}%` });
      s.append(d); return d;
    });
    s.append(btn('btn corner', 'BACK', () => g.toTracks()));
    for (let p = 0; p < g.players; p++) this.boatPanel(p);
  }
  boatPanel(p) {
    const g = this.game, d = this.panels[p], b = g.fleet[g.boatIndex[p]], st = b.stats, r = g.rivals.owner(b), open = g.rivals.open(b);
    const bars = el('div', 'stats');
    for (const [k, l] of [['topSpeed', 'TOP SPEED'], ['accel', 'ACCELERATION'], ['handling', 'HANDLING'], ['boost', 'BOOST'], ['weight', 'WEIGHT']]) {
      const r = el('div'), t = el('i'); t.style.width = `${Math.round(num(st[k], 0.5) * 100)}%`; const w = el('span', 'bar'); w.append(t);
      r.append(el('span', '', l), w); bars.append(r);
    }
    const head = el('div', 'phead'); head.append(el('em', '', `P${p + 1}`), el('span', '', g.input.label(p, g.players)));
    const pick = el('div', 'pick');
    const arrow = (dir, ch, name) => { const a = btn('arrow', ch, () => g.boatNav(p, dir)); a.setAttribute('aria-label', name); return a; };
    pick.append(arrow('left', '◀', 'Previous boat'), el('h2', '', b.name), arrow('right', '▶', 'Next boat'));
    const ok = p === 0 ? 'SHIFT / SPACE' : 'ENTER';
    const ready = btn(`btn primary ready${g.ready[p] ? ' on' : ''}${open ? '' : ' shut'}`, !open ? 'LOCKED' : g.ready[p] ? 'READY' : p === 0 && g.touch.offered ? 'READY UP' : `READY UP  (${p > 1 ? 'A BUTTON' : g.players === 1 ? 'ENTER' : ok})`, () => g.boatNav(p, 'ok'));
    const box = el('div', 'pbox'); box.append(...(r ? [this._owner(r, open)] : []), pick, el('p', open ? '' : 'how', open ? b.description || '' : this._how(r)), bars);
    if (g.trial) { const t = g.trials.boatBest(g.courseOf(g.trackDef), b.id); box.append(el('div', 'boat-best', t ? `BEST IN THIS BOAT ${fmtMs(t)}` : 'NO TIME IN THIS BOAT YET')); }
    const go = el('div', 'go'); box.append(go);
    if (g.unlocks.any && !r) {              // Paint belongs to the boat, so it is the same for every player
      const shop = btn('btn paint', '', () => g.toGarage(p)), key = g.input.playerPad(p, g.players) || p > 1 ? ' (Y)' : this._key(p ? '/' : 'R');
      shop.append(el('span', '', `PAINT SHOP${key}`), el('em', 'coin', String(g.unlocks.balance)));
      shop.setAttribute('aria-label', `Paint shop. ${b.name} wears ${g.unlocks.wearing(b)?.name || 'stock paint'}. ${g.unlocks.balance} storm eyes to spend.`);
      go.append(shop);
    }
    go.append(ready);
    d.replaceChildren(head, box); d.classList.toggle('is-ready', g.ready[p]); d.classList.toggle('is-locked', !open);
  }
  _owner(r, open) { const n = el('div', 'owner'); n.style.setProperty('--r', r.boat.colors.accent); n.append(emblem(r), el('b', '', open ? `WON FROM ${r.name.toUpperCase()}` : `${r.name.toUpperCase()}’S BOAT`), ...(open ? [] : [el('i', '', 'LOCKED')])); return n; }
  _how(r) { return `Finish ahead of ${r.name} on ${this.game.content.tracks.find((t) => t.id === r.trackId).name}. One win unlocks it for every player here.`; }
  /** Asked for a boat that isn't won yet. */
  locked(p) { const n = this.panels[p]?.querySelector('.how'); n?.animate?.([{ transform: 'none' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }], { duration: 220 }); }

  /** The paint shop. `at`: the row the cursor starts on, 'boat' or 'skins'. */
  garage(at = 'skins') {
    const g = this.game, u = g.unlocks, def = g.garageDef, list = [null, ...skinsOf(def)], worn = u.wearing(def);
    const purse = el('div', 'purse'); purse.append(el('b', 'coin', String(u.balance)), el('span', '', 'STORM EYES TO SPEND'), el('small', '', `${u.collected} of ${u.total} collected, ${u.spent} spent`));
    // Left and right change the boat while the cursor is on this row.
    const boat = el('div', 'pick'), step = (d) => { g.audio.play('move'); g.garageBoat(d); };
    const arrow = (d, ch, name) => { const a = btn('arrow', ch, () => step(d)); a.setAttribute('aria-label', name); return a; };
    boat.append(arrow(-1, '◀', 'Previous boat'), el('h2', '', def.name), arrow(1, '▶', 'Next boat'));
    const row = el('div', 'skins'), say = el('p', 'say'), use = btn('btn primary use', '', () => g.garageUse()), back = btn('btn corner', 'BACK', () => g.leaveGarage());
    say.setAttribute('role', 'status');
    const short = (s) => s.cost - u.balance;
    const show = (i) => {                   // the one place that marks the paint on show
      const s = list[i];
      cards.forEach((c, j) => { c.classList.toggle('on', i === j); c.setAttribute('aria-pressed', String(i === j)); });
      use.textContent = s === worn ? 'EQUIPPED' : u.has(def, s) ? 'EQUIP' : short(s) > 0 ? `${short(s)} MORE EYE${short(s) > 1 ? 'S' : ''} NEEDED` : `UNLOCK FOR ${s.cost}`;
      use.classList.toggle('off', s === worn || (!u.has(def, s) && short(s) > 0));
      say.textContent = !u.saved ? 'This browser is not saving, so new paint lasts until you close the page.'
        : s === worn ? `${def.name} races in this paint, whoever drives it.`
          : u.has(def, s) ? 'Yours. Put it on whenever you like, free.'
            : short(s) > 0 ? 'Locked. Storm eyes are hidden on every track. Collect more to unlock this paint.' : 'Locked. Unlock it once and it stays yours. Looks only: the boat drives the same.';
    };
    const cards = list.map((s, i) => {
      const c = btn('skin', ''), look = painted(def, s), mine = u.has(def, s);
      const state = el('i', s === worn ? 'worn' : '', s === worn ? 'EQUIPPED' : !mine ? 'LOCKED' : s ? 'UNLOCKED' : 'FREE');
      c.append(liverySwatch(look, styleOf(def).design, 240, 60), el('b', '', s ? s.name || s.id : 'Stock'), state);
      if (!mine) { const price = el('span', 'coin', String(s.cost)); price.setAttribute('aria-label', `${s.cost} storm eyes`); c.append(price); if (short(s) > 0) c.classList.add('dear'); }
      c.onselectitem = () => { g.garagePreview(s); show(i); };
      // The first click or tap looks. One on the paint already on show acts, as does Enter or gamepad A.
      c.addEventListener('click', () => { if (g.garage.skin === s) g.garageUse(); else { g.audio.play('move'); this._select(1, i); } });
      return c;
    });
    row.append(...cards);
    const box = el('div', 'pbox'); box.append(boat, row, say, use);
    this._screen('garage', el('h1', '', 'PAINT SHOP'), back, purse, box);
    const on = Math.max(0, list.indexOf(g.garage.skin));
    show(on); this._grid([[boat], cards, [use]], at === 'boat' ? 0 : 1, at === 'boat' ? 0 : on);
    this.move = (a) => {
      if (this.ask || this.r !== 0) return false;
      if (a === 'left' || a === 'right') { step(a === 'left' ? -1 : 1); return true; }
      if (a === 'ok') { this.nav('down'); return true; }
      return false;
    };
  }
  /** Nothing is spent without a yes here, and the cursor starts on NO, so pressing twice by accident is harmless. */
  askUnlock(def, skin) {
    const g = this.game, u = g.unlocks, wrap = el('div', 'ask'), box = el('div', 'dialog');
    const no = btn('btn', 'NOT NOW', () => this.unask()), yes = btn('btn primary', `UNLOCK FOR ${skin.cost}`, () => g.garageBuy());
    const foot = el('div', 'foot'); foot.append(no, yes);
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', `Unlock ${skin.name}?`);
    box.append(el('h1', '', `UNLOCK ${(skin.name || skin.id).toUpperCase()}?`), el('p', '', `It costs ${skin.cost} of your ${u.balance} storm eyes and leaves ${u.balance - skin.cost}. ${def.name} puts it on right away. Your collection stays as it is.`), foot);
    wrap.append(box); for (const n of this.root.firstChild.children) n.inert = true;
    this.root.firstChild.append(wrap); this.ask = wrap;
    this._grid([[no, yes]]);
  }
  /** Closes the question. False if none was open. */
  unask() { if (!this.ask) return false; this.garage(); return true; }
  tooDear() { const p = this.root.querySelector('.purse'); p?.animate?.([{ transform: 'none' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }], { duration: 220 }); }

  pause() {
    const g = this.game, box = el('div', 'dialog');
    const b = [btn('btn primary', 'RESUME', () => g.resume()), btn('btn', g.trial ? 'RESTART RUN' : 'RESTART RACE', () => g.startRace(true))];
    if (g.players === 2) b.push(btn('btn', `SPLIT: ${g.split === 'rows' ? 'TOP / BOTTOM' : 'SIDE BY SIDE'}`, (e) => { g.toggleSplit(); e.currentTarget.textContent = `SPLIT: ${g.split === 'rows' ? 'TOP / BOTTOM' : 'SIDE BY SIDE'}`; }));
    b.push(btn('btn', 'SOUND', () => this.sound(() => { this.pause(); this._select(this.rows.findIndex(([x]) => x.textContent === 'SOUND'), 0); })),
      btn('btn', 'CHANGE TRACK', () => g.toTracks()), btn('btn', 'QUIT TO TITLE', () => g.toTitle()));
    this.tch = btn('btn', '', () => { g.touch.cycle(); g.audio.play('move'); this.touchChanged(); });
    b.splice(-2, 0, ...[this._crash('btn'), this._gfx('btn'), this._full('btn'), this.tch].filter(Boolean));
    if (g.draft) b.splice(1, 0, btn('btn', 'BACK TO EDITOR', () => g.toEditor()));
    const half = Math.ceil(b.length / 2); box.style.setProperty('--half', half);     // two columns on short screens
    box.append(el('h1', '', 'PAUSED'), ...b);
    this._screen('pause', box); this._grid(b.map((x) => [x])); this.touchChanged();
    this.move = (a) => this._sideways(a, box, half, b.length);
  }

  /** Volumes, from the title and from the pause menu. `back` draws the screen it was opened from. */
  sound(back) {
    const { audio } = this.game, box = el('div', 'dialog'); this.snd = btn('btn', '', () => this.game.toggleMute());
    const b = [this._slider('MUSIC', 'music'), this._slider('EFFECTS', 'sfx'), this._slider('VOICES', 'voice'), audio.hasAmbience && this._slider('AMBIENCE', 'ambience'), this.snd, btn('btn primary', 'BACK', () => this.unsound())].filter(Boolean);
    box.style.setProperty('--half', Math.ceil(b.length / 2)); box.append(el('h1', '', 'SOUND'), ...b);
    this._screen('pause', box); this.leave = back; this._grid(b.map((x) => [x])); this.soundChanged();
    this.move = (a) => {
      const row = this.rows[this.r]?.[0];
      if (row?.nudge && (a === 'left' || a === 'right')) { row.nudge(a === 'left' ? -1 : 1); return true; }
      return this._sideways(a, box, Math.ceil(b.length / 2), b.length);
    };
  }
  /** Closes the sound screen. False if it wasn't open. */
  unsound() { const back = this.leave; if (!back) return false; back(); return true; }

  /** Time trial: the time, what it was up against, and what comes next. */
  _trialResults(race) {
    const g = this.game, r = race.trial.result, box = el('div', 'dialog wide trial'), e = race.humans[0];
    const top = el('div', 'run'), said = el('p', 'verdict', r.record ? (r.was ? `NEW RECORD, ${(r.was.timeSec - r.timeSec).toFixed(3)} FASTER` : 'FIRST TIME ON THIS COURSE') : r.boatRecord ? `BEST IN THIS BOAT, ${fmtGap(r.timeSec - r.was.timeSec, 3)} OFF THE RECORD` : `${fmtGap(r.timeSec - r.was.timeSec, 3)} OFF THE RECORD`);
    if (r.medal) top.append(this._medal(r.medal)); top.append(el('b', '', fmtMs(r.timeSec)));
    const best = r.record ? { timeSec: r.timeSec, boatId: e.boat.def.id } : r.was, facts = el('div', 'facts');
    const fact = (k, v, sub = '') => { const d = el('div'); d.append(el('span', '', k), el('b', '', v), el('small', '', sub)); facts.append(d); };
    fact('RECORD', fmtMs(best.timeSec), this._boatName(best.boatId));
    fact(`BEST IN ${e.boat.def.name.toUpperCase()}`, fmtMs(r.boatRecord ? r.timeSec : r.own));
    if (r.next) fact(`NEXT: ${r.next.medal.toUpperCase()}`, fmtMs(r.next.timeSec).slice(0, -4), `${(r.timeSec - r.next.timeSec).toFixed(3)} to find`);
    const notes = [];
    if (r.record) notes.push(r.ghost ? 'This run is the ghost to beat now.' : 'The run was too long to keep as a ghost. The time counts.');
    if (!r.saved) notes.push(g._keeps ? 'This browser is not saving everything, so some of it lasts only until you close the page.' : 'Random courses are not saved, so this time lasts until you close the page.');
    const b = [btn('btn primary', 'TRY AGAIN', () => g.startRace(true)), btn('btn', 'CHANGE BOAT', () => g.toBoats()), btn('btn', 'CHANGE TRACK', () => g.toTracks()), btn('btn', 'TITLE', () => g.toTitle())];
    const foot = el('div', 'foot'); foot.append(...b);
    box.append(el('h1', '', race.track.def.name.toUpperCase()), top, said, facts, ...(notes.length ? [el('p', 'note', notes.join(' '))] : []), foot);
    this.refresh = null; this._screen('results', box); this._grid([b]);
  }

  _duel(race) {
    const { rival } = race.rival, won = race.beaten, n = el('div', `duel${won ? ' won' : ''}`), said = el('div'), gap = el('small'), best = Math.min(...race.humans.map((h) => h.finishTime)); n.style.setProperty('--r', rival.boat.colors.accent);
    said.append(el('b', '', won ? `${rival.name.toUpperCase()} BEATEN${race.humans.length > 1 ? ` BY PLAYER ${won.player + 1}` : ''}` : `${rival.name.toUpperCase()} GETS AWAY`), gap);
    const line = won ? rival.lines.lose : rival.lines.win; if (line) said.append(el('q', '', line));
    said.append(el('span', '', won?.fresh ? `The ${rival.boat.name} is yours, for every player on this browser.${this.game.rivals.saved ? '' : ' This browser is not saving, so only until you close the page.'}` : won || this.game.rivals.has(rival) ? `The ${rival.boat.name} is already yours.` : `Finish ahead to win the ${rival.boat.name}.`));
    n.append(emblem(rival), said);
    const show = () => { const d = race.rival.finishTime === null ? null : race.rival.finishTime - best; gap.textContent = d === null ? 'STILL ON THE WATER' : `BY ${Math.abs(d).toFixed(2)} S`; };
    show(); return { box: n, gap: show };
  }

  results(race) {
    if (race.trial) return this._trialResults(race);
    const g = this.game, box = el('div', 'dialog wide'), t = el('table'), tb = el('tbody');
    const hr = el('tr'); ['', 'RACER', 'BOAT', ...(race.rings ? ['POINTS', 'RINGS', 'TIME'] : race.sprint ? ['TIME', 'GAP'] : ['TIME', 'BEST LAP'])].forEach((x) => hr.append(el('th', '', x)));
    const th = el('thead'); th.append(hr); t.append(th, tb);
    // Whoever is still out there is measured by how far there is to go.
    const gapTo = (e, i) => (e.finishTime === null ? `${Math.round(race.sprint.left(e)).toLocaleString('en')} m to go` : i ? `+${(e.finishTime - race.standings[0].finishTime).toFixed(2)}` : '');
    const fill = () => tb.replaceChildren(...race.standings.map((e, i) => {
      const r = el('tr', e.player >= 0 ? 'me' : e.rival ? 'foe' : ''); if (e.rival) r.style.setProperty('--r', e.rival.boat.colors.accent); if (e.player >= 0) r.style.setProperty('--p', playerColor(e.player));
      const time = e.finishTime === null ? 'racing' : fmtTime(e.finishTime);
      [String(i + 1), e.boat.name, e.boat.def.name, ...(race.rings ? [e.ring.points.toLocaleString('en'), `${e.ring.hit}/${race.rings.total}`, time] : race.sprint ? [time, gapTo(e, i)] : [time, fmtTime(e.bestLap)])].forEach((x) => r.append(el('td', '', x)));
      if (e.rival) r.children[1].prepend(emblem(e.rival));
      return r;
    }));
    // Points keep coming in until the last boat is home, so in Ring Master the headline waits for them.
    const head = el('h1');
    const update = () => {
      fill(); const top = race.standings[0], final = !race.rings || race.settled;
      head.textContent = !final ? 'RIVALS STILL SCORING' : top.player >= 0 ? `PLAYER ${top.player + 1} WINS` : 'RACE RESULTS';
    };
    // How the duel went, and what came of it. The gap has to wait until the rival is home.
    const duel = race.rival && this._duel(race);
    update(); this.refresh = () => { update(); duel?.gap(); };
    const b = [btn('btn primary', 'RACE AGAIN', () => g.startRace(true)), btn('btn', 'CHANGE BOATS', () => g.toBoats()), btn('btn', 'CHANGE TRACK', () => g.toTracks()), btn('btn', 'TITLE', () => g.toTitle())];
    if (g.draft) b.splice(1, 0, btn('btn', 'BACK TO EDITOR', () => g.toEditor()));
    const foot = el('div', 'foot'); foot.append(...b);
    const { eyes, found } = race.drama, fresh = eyes.filter((o) => o.got && !o.had).length;
    const note = eyes.length ? [el('p', 'eyes-line', `STORM EYES ${found}/${eyes.length}${fresh ? `, +${fresh} THIS RACE` : ''}`)] : [];
    if (race.beaten?.fresh) b.splice(1, 0, btn('btn', `DRIVE THE ${race.rival.boat.def.name.toUpperCase()}`, () => { g.boatIndex[race.beaten.player] = g.rivals.boats.indexOf(race.rival.rival.boat); g.toBoats(); }));
    foot.replaceChildren(...b);
    box.append(head, ...(duel ? [duel.box] : []), t, ...note, foot);
    this._screen('results', box); this._grid([b]);
  }
}
