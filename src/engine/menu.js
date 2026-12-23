import { Track } from './track.js';
import { fmtTime, num } from './util.js';
import { playerColor } from './hud.js';

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const btn = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; };

function trackSvg(def) {
  const t = new Track(def), b = t.bounds, w = b.maxX - b.minX, h = b.maxZ - b.minZ, pad = 45;
  let d = '';
  for (let i = 0; i < t.n; i += 4) d += `${i ? 'L' : 'M'}${t.x[i].toFixed(0)} ${t.z[i].toFixed(0)}`;
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', `${b.minX - pad} ${b.minZ - pad} ${w + pad * 2} ${h + pad * 2}`); s.setAttribute('aria-hidden', 'true');
  const path = (width, color) => { const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', `${d}Z`); p.setAttribute('fill', 'none'); p.setAttribute('stroke', color); p.setAttribute('stroke-width', width); p.setAttribute('stroke-linejoin', 'round'); s.append(p); };
  path(46, 'rgba(3,10,28,.45)'); path(20, '#fff');
  const c = document.createElementNS(s.namespaceURI, 'circle'); c.setAttribute('cx', t.x[0]); c.setAttribute('cy', t.z[0]); c.setAttribute('r', 22); c.setAttribute('fill', '#ff6a1a'); s.append(c);
  return s;
}

/** All menu screens. The game owns the state; this draws it and reports choices. */
export class Menu {
  constructor(root, game) { this.root = root; this.game = game; this.rows = []; this.r = 0; this.c = 0; this.name = null; }

  _screen(name, ...nodes) {
    this.name = name; this.sizer?.disconnect(); this.sizer = null; this.move = null; this.rows = []; this.r = this.c = 0;
    const s = el('section', `screen ${name}`); s.append(...nodes);
    this.root.replaceChildren(s); this.root.hidden = false;
    return s;
  }
  hide() { this.name = null; this.sizer?.disconnect(); this.sizer = null; this.root.replaceChildren(); this.root.hidden = true; }

  _grid(rows, r = 0, c = 0) {
    this.rows = rows;
    rows.forEach((row, i) => row.forEach((b, j) => {
      // Only a mouse that really moves takes the cursor. Browsers also send events when the page scrolls or redraws under a
      // resting mouse. Buttons that act on being selected (tracks, rules) never react to hovering: they need a click.
      if (!b.onselectitem) b.addEventListener('pointermove', (e) => { if (e.movementX || e.movementY) this._select(i, j); });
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
  qualityChanged() { if (this.gfx?.isConnected) this.gfx.textContent = `GRAPHICS: ${this.game.qualityLabel}`; }

  /** Null where the browser has no fullscreen, so there is never a dead button. */
  _full(cls) { this.fs = this.game.fullscreen.supported ? btn(cls, '', () => this.game.toggleFullscreen()) : null; this.fullscreenChanged(); return this.fs; }
  fullscreenChanged(refused = false) {
    if (!this.fs) return;
    const { on } = this.game.fullscreen;
    this.fs.textContent = refused ? 'PRESS F ON THE KEYBOARD' : on ? 'EXIT FULLSCREEN (F)' : 'FULLSCREEN (F)';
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
    list.append(...bs);
    const keys = el('div', 'keys');
    [['P1', 'W A S D', 'SHIFT to boost'], ['P2', 'ARROW KEYS', 'ENTER to boost'], ['PAD', 'RT / LT + STICK', 'X or RB to boost'],
      ['KEYS', g.fullscreen.supported ? 'P pause   F fullscreen' : 'P pause', ''], ['BOOST', 'GRAB THE GREEN BOLTS', '']].forEach(([p, m, b], i) => {
      const k = el('div'); k.style.setProperty('--p', ['#ff7a2b', '#2fd4ff', '#c9d6ea', '#c9d6ea', '#d4ff4a'][i]); k.append(el('b', '', p), el('span', '', m), el('span', '', b)); keys.append(k);
    });
    const extra = el('div', 'extras'), more = [btn('chip', 'TRACK EDITOR', () => g.toEditor()), this._gfx('chip'), this._full('chip'), this._install()].filter(Boolean);
    extra.append(...more);
    this._screen('title', logo, list, extra, keys);
    this._grid([...bs.map((b) => [b]), more], Math.max(0, g.players - 1));
    this.extras = more; this.installChanged();
  }

  /** `cursor` is the footer button to stay on, for actions that redraw this screen. */
  tracks(cursor = null) {
    const g = this.game, grid = el('div', 'cards'), pick = el('p', 'pick-line'), list = g.trackList();
    grid.tabIndex = -1;
    const show = (i) => {                                    // the one place that marks the chosen track
      cards.forEach((c, j) => { c.classList.toggle('on', i === j); c.setAttribute('aria-pressed', String(i === j)); });
      const t = list[i];
      pick.replaceChildren(el('b', '', t.def.name), el('span', '', t.random ? 'A new generated course. Press R to reroll.' : t.def.description || ''));
    };
    const cards = list.map((t, i) => {
      const c = btn('card', '');
      const th = t.def.theme || {};
      const css = (v, d) => (typeof v === 'string' ? v : d);
      const art = el('div', 'art'); art.style.background = `linear-gradient(${css(th.sky, '#4a86c8')}, ${css(th.fog, '#bcd6e6')} 55%, ${css(th.water, '#0e6c86')} 56%)`;
      try { art.append(trackSvg(t.def)); } catch (e) { console.warn(`[stormwake] no preview for ${t.def.id}`, e); }
      if (t.custom) art.append(el('span', 'badge custom', 'CUSTOM'));
      if (t.random) art.append(el('span', 'badge', 'RANDOM'));
      c.append(art, el('b', '', t.def.name));
      c.onselectitem = () => { g.pickTrack(i); show(i); };
      // First click chooses, so the footer (and EDIT THIS TRACK) can act on it. A click on the chosen track goes on.
      // Enter and gamepad A arrive as clicks without a pointer, always on the chosen one.
      c.addEventListener('click', () => { if (i === g.trackIndex) g.toBoats(); else { g.audio.play('move'); this._select(0, i); } });
      return c;
    });
    grid.append(...cards);
    const rules = el('div', 'chips'), info = el('p', 'hint');
    const chips = g.content.rules.map((r, i) => btn('chip', r.name, () => this._select(1, i)));
    const set = (i) => {
      g.rulesIndex = i;
      chips.forEach((b, j) => { b.classList.toggle('on', i === j); b.setAttribute('aria-pressed', String(i === j)); });
      const r = g.content.rules[i];
      info.textContent = `${r.laps} laps, ${num(r.aiCount, 0) || 'no'} AI rivals, ${num(r.boost?.speedMult, 1.4)}x boost, collisions ${r.collisions === false ? 'off' : 'on'}`;
    };
    chips.forEach((b, i) => { b.onselectitem = () => set(i); });
    rules.append(el('span', 'lbl', 'RULES'), ...chips, info);
    set(g.rulesIndex);
    const foot = el('div', 'foot');
    const back = btn('btn', 'BACK', () => g.toTitle()), next = btn('btn primary', 'CHOOSE BOATS', () => g.toBoats());
    const bottom = [back];
    if (g.content.randomTrack) bottom.push(btn('btn', 'REROLL RANDOM', () => g.reroll(true)));
    bottom.push(btn('btn', 'TRACK EDITOR', () => g.toEditor()), btn('btn', 'EDIT THIS TRACK', () => g.editSelected()), next);
    foot.append(...bottom);
    this._screen('tracks', el('h1', '', 'CHOOSE YOUR WATER'), grid, pick, rules, foot);
    show(g.trackIndex);
    this._grid([cards, chips, bottom], cursor ? 2 : 0, cursor ? Math.max(0, bottom.findIndex((b) => b.textContent === cursor)) : g.trackIndex);

    // Cards fill the space between the title and the footer. Pick the column count that shows every track as large as
    // possible; past the point where they would be unreadable, this grid alone scrolls and keeps the cursor in view.
    const fit = () => {
      const n = cards.length, W = grid.clientWidth, H = grid.clientHeight, short = innerHeight <= 480, gap = short ? 8 : 12, least = short ? 76 : 104;
      if (!W || !H) return;
      let best = null;
      for (let cols = 1; cols <= n; cols++) {
        const w = (W - gap * (cols - 1)) / cols, rows = Math.ceil(n / cols), room = (H - gap * (rows - 1)) / rows;
        if (w < 128 && cols > 1) break;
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
      if (this.r !== 0 || (a !== 'up' && a !== 'down')) return false;
      const n = cards.length, row = Math.floor(this.c / this.cols), rows = Math.ceil(n / this.cols);
      if (a === 'down' && row === rows - 1) return false;     // on to the rules
      if (a === 'up' && row === 0) return true;
      this._select(0, Math.min(n - 1, this.c + (a === 'down' ? this.cols : -this.cols))); g.audio.play('move');
      return true;
    };
  }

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
    const g = this.game, d = this.panels[p], b = g.content.boats[g.boatIndex[p]], st = b.stats;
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
    const ready = btn(`btn primary ready${g.ready[p] ? ' on' : ''}`, g.ready[p] ? 'READY' : `READY UP  (${p > 1 ? 'A BUTTON' : g.players === 1 ? 'ENTER' : ok})`, () => g.boatNav(p, 'ok'));
    const box = el('div', 'pbox'); box.append(pick, el('p', '', b.description || ''), bars, ready);
    d.replaceChildren(head, box); d.classList.toggle('is-ready', g.ready[p]);
  }

  pause() {
    const g = this.game, box = el('div', 'dialog');
    const b = [btn('btn primary', 'RESUME', () => g.resume()), btn('btn', 'RESTART RACE', () => g.startRace())];
    if (g.players === 2) b.push(btn('btn', `SPLIT: ${g.split === 'rows' ? 'TOP / BOTTOM' : 'SIDE BY SIDE'}`, (e) => { g.toggleSplit(); e.currentTarget.textContent = `SPLIT: ${g.split === 'rows' ? 'TOP / BOTTOM' : 'SIDE BY SIDE'}`; }));
    b.push(btn('btn', `SOUND: ${g.audio.muted ? 'OFF' : 'ON'}`, (e) => { e.currentTarget.textContent = `SOUND: ${g.audio.toggle() ? 'OFF' : 'ON'}`; }),
      btn('btn', 'CHANGE TRACK', () => g.toTracks()), btn('btn', 'QUIT TO TITLE', () => g.toTitle()));
    b.splice(-2, 0, ...[this._gfx('btn'), this._full('btn')].filter(Boolean));
    if (g.draft) b.splice(1, 0, btn('btn', 'BACK TO EDITOR', () => g.toEditor()));
    box.append(el('h1', '', 'PAUSED'), ...b);
    this._screen('pause', box); this._grid(b.map((x) => [x]));
  }

  results(race) {
    const g = this.game, box = el('div', 'dialog wide'), t = el('table'), tb = el('tbody');
    const hr = el('tr'); ['', 'RACER', 'BOAT', 'TIME', 'BEST LAP'].forEach((x) => hr.append(el('th', '', x)));
    const th = el('thead'); th.append(hr); t.append(th, tb);
    const fill = () => tb.replaceChildren(...race.order.map((e, i) => {
      const r = el('tr', e.player >= 0 ? 'me' : ''); if (e.player >= 0) r.style.setProperty('--p', playerColor(e.player));
      [String(i + 1), e.boat.name, e.boat.def.name, e.finishTime === null ? 'racing' : fmtTime(e.finishTime), fmtTime(e.bestLap)].forEach((x) => r.append(el('td', '', x)));
      return r;
    }));
    fill(); this.refresh = fill;
    const b = [btn('btn primary', 'RACE AGAIN', () => g.startRace()), btn('btn', 'CHANGE BOATS', () => g.toBoats()), btn('btn', 'CHANGE TRACK', () => g.toTracks()), btn('btn', 'TITLE', () => g.toTitle())];
    if (g.draft) b.splice(1, 0, btn('btn', 'BACK TO EDITOR', () => g.toEditor()));
    const foot = el('div', 'foot'); foot.append(...b);
    const top = race.order[0];
    box.append(el('h1', '', top.player >= 0 ? `PLAYER ${top.player + 1} WINS` : 'RACE RESULTS'), t, foot);
    this._screen('results', box); this._grid([b]);
  }
}
