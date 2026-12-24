import { clamp } from './util.js';
import { placeRings } from './rings.js';
import { THEMES, blankTrack, clone, copyOf, fromJson, inspect, biomeOf, newId, readStore, toJson, withBiome, writeStore } from './customTracks.js';

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const btn = (cls, text, fn, title) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); if (title) { b.title = title; if (text.length < 3) b.setAttribute('aria-label', title); } return b; };
const round = (v, d = 1) => Math.round(v / d) * d;
const wrap01 = (t) => ((t % 1) + 1) % 1;
const fix = (v, n) => Number(v.toFixed(n));

const TOOLS = [
  ['point', 'POINTS', 'Click water to add a point, drag to move it'],
  ['buoy', 'BUOY', 'Click the course to drop a buoy'],
  ['ramp', 'RAMP', 'Click the course to drop a ramp'],
  ['arch', 'ARCH', 'Click the course to put an arch over it'],
  ['rock', 'ROCK', 'Click the course to drop a rock'],
];
const COLOR = { buoy: '#ff5a2a', ramp: '#ffc61a', arch: '#2fd4ff', rock: '#a99a8c', boost: '#1f8bff', barrier: '#c98a4a', activator: '#2dff7a', eye: '#ffd257', ring: '#ff9df0' };
const RED_TIER = '#ff2a2a';
const MIN_POINTS = 8, DRAFT = 'stormwake.draft';

/** Top-down track editor. Edits a plain track JSON; the 3D game never sees a half-finished one. */
export class Editor {
  constructor(root, game) {
    this.root = root; this.game = game; this.isOpen = false;
    this.undoStack = []; this.redoStack = []; this.sel = null; this.tool = 'point';
    this.view = { x: 0, z: 0, s: 1 };
    addEventListener('keydown', (e) => this._key(e));
  }

  // ---- lifecycle ----
  open(def) {
    if (!this.ui) this._build();
    this.isOpen = true; this.root.hidden = false; this.game.renderer.domElement.hidden = true;
    if (!this.def) {
      const draft = readStore(DRAFT);
      this.def = draft && !inspect(draft, this.game.content.validateTrack).errors.length ? draft : blankTrack();
    }
    if (def) this.load(def);
    this._players(this.game.players);
    this._changed(); this._resize(); this.fit();
    this.canvas.focus({ preventScroll: true });
  }
  close() { this._closeDialog(); this.isOpen = false; this.root.hidden = true; this.game.renderer.domElement.hidden = false; clearTimeout(this.draftTimer); this._keepDraft(); }
  /** Survive a reload. Only valid states are kept, so a half-typed field can't cost the whole track. */
  _keepDraft() { if (this.def && !this.check?.errors.length) writeStore(DRAFT, this.def); }

  /** Replace the document. Goes through undo, so opening something never loses the current track. */
  load(def) { this.edit(() => { this.def = clone(def); this.sel = null; }); this.fit(); }

  // ---- document ----
  /** Run a change. Consecutive edits with the same `key` (a slider drag, typing) undo as one. */
  edit(fn, key = null) {
    if (!key || key !== this.lastKey) {
      this.undoStack.push(JSON.stringify(this.def)); if (this.undoStack.length > 120) this.undoStack.shift();
      this.redoStack.length = 0;
    }
    this.lastKey = key;
    fn(this.def); this._changed();
  }
  undo(back = true) {
    const [from, to] = back ? [this.undoStack, this.redoStack] : [this.redoStack, this.undoStack];
    if (!from.length || this.drag) return;
    to.push(JSON.stringify(this.def)); this.def = JSON.parse(from.pop());
    this.sel = null; this.lastKey = null; this._changed();
  }

  _changed() {
    this.check = inspect(this.def, this.game.content.validateTrack);
    // Keep drawing the last good shape while a number is briefly invalid.
    this.track = this.check.track || this.track;
    if (this.check.track) this._pointPositions();
    clearTimeout(this.draftTimer);
    this.draftTimer = setTimeout(() => this._keepDraft(), 400);
    this._sync(); this.draw();
  }

  /** Arc length of every control point, so clicks know which segment they fall in. */
  _pointPositions() {
    const t = this.track; let from = 0;
    this.ps = this.def.spline.map(([x, z], i) => {
      if (!i) return 0;
      let best = -1, bd = Infinity;
      for (let j = from; j < t.n; j++) {
        const d = Math.hypot(t.x[j] - x, t.z[j] - z);
        if (d < bd) { bd = d; best = j; } else if (bd < t.ds * 1.5 && d > bd + 4) break;
      }
      from = Math.max(from, best); return from * t.ds;
    });
  }

  _addPoint(x, z) {
    if (!this.track) return;
    const { s } = this.track.locate(x, z); let i = this.ps.length - 1;
    while (i > 0 && this.ps[i] > s) i--;
    this.edit((d) => { d.spline.splice(i + 1, 0, [round(x), round(z)]); this.sel = { kind: 'point', i: i + 1 }; });
  }
  _addProp(type, x, z) {
    if (!this.track) return;
    this.edit((d) => { d.props.push({ type, t: 0, offset: 0, scale: 1 }); this.sel = { kind: 'prop', i: d.props.length - 1 }; this._placeProp(d.props.at(-1), x, z); });
  }
  _placeProp(p, x, z) {
    const { s, lat } = this.track.locate(x, z), path = p.type === 'barrier' && this.track.shortcuts.find((q) => q.id === p.shortcut);
    if (path) { p.t = fix(clamp(s, path.s0 + 1, path.s1 - 1) / this.track.length, 4); return; }      // it slides along its path
    p.t = fix(wrap01(s / this.track.length), 4) % 1;
    const o = clamp(lat / this.track.half, -1, 1); p.offset = Math.abs(o) < 0.07 ? 0 : fix(o, 2);
  }
  /** Rotate the loop so point i is the start line, keeping every prop where it is on the water. */
  _makeStart(d, i) {
    const shift = this.ps[i] / this.track.length;
    d.spline = [...d.spline.slice(i), ...d.spline.slice(0, i)];
    // An arch on the old start line is the start gantry: it moves with the line.
    for (const p of d.props) if (!(p.type === 'arch' && Math.min(p.t, 1 - p.t) < 0.008)) p.t = fix(wrap01(p.t - shift), 4) % 1;
    const to = (t) => fix(wrap01(t - shift), 4) % 1;
    for (const o of d.collectables || []) o.t = to(o.t);
    if (d.rings) { for (const o of d.rings) o.t = to(o.t); d.rings.sort((a, b) => a.t - b.t); }
    for (const c of d.shortcuts || []) { c.start = to(c.start); c.end = to(c.end); }
    this._keepPaths(d);
    if (d.elevation) {
      const h = fix(this.track.heightAt(shift * this.track.length), 1), keys = d.elevation.slice(0, -1).map((k) => ({ ...k, t: to(k.t) })).filter((k) => k.t > 0.002 && k.t < 0.998);
      d.elevation = [{ t: 0, height: h }, ...keys.sort((a, b) => a.t - b.t).filter((k, i, all) => !i || k.t > all[i - 1].t), { t: 1, height: h }];
    }
  }
  /** A hidden path can't run across the start line. Drop one that now would, along with everything on it. */
  _keepPaths(d) {
    const gone = (d.shortcuts || []).filter((c) => c.start >= c.end).map((c) => c.id);
    if (!gone.length) return;
    const stay = (o) => !gone.includes(o.shortcut);
    d.shortcuts = d.shortcuts.filter((c) => !gone.includes(c.id)); d.props = d.props.filter(stay); for (const k of ['collectables', 'rings']) if (d[k]) d[k] = d[k].filter(stay);
    this.toast('Removed a hidden path that crossed the start line');
  }
  setStart(i) { if (i > 0) this.edit((d) => { this._makeStart(d, i); this.sel = { kind: 'point', i: 0 }; }); }
  reverse() {
    this.edit((d) => {
      d.spline = [d.spline[0], ...d.spline.slice(1).reverse()];
      // A raised ring stays past its ramp, or nobody could reach it. The rest mirror like everything else.
      const ramps = d.props.filter((p) => p.type === 'ramp').map((p) => ({ ...p }));
      for (const o of d.rings || []) {
        const r = o.height > 0 && ramps.find((p) => o.t > p.t && (o.t - p.t) * this.track.length < 60 && Math.abs(p.offset - o.offset) < 0.1);
        o.t = fix(wrap01(r ? 1 - r.t + (o.t - r.t) : 1 - o.t), 4) % 1; o.offset = -o.offset || 0;
      }
      d.rings?.sort((a, b) => a.t - b.t);
      for (const p of d.props) {
        // An activator has to be met before its hidden path, so it keeps its lead on the mouth.
        const c = p.type === 'activator' && (d.shortcuts || []).find((q) => q.id === p.shortcut);
        p.t = fix(wrap01(c ? 1 - c.end - (c.start - p.t) : 1 - p.t), 4) % 1; p.offset = -p.offset || 0;
      }
      for (const o of d.collectables || []) { o.t = fix(wrap01(1 - o.t), 4) % 1; o.offset = -o.offset || 0; }
      for (const c of d.shortcuts || []) { [c.start, c.end] = [fix(1 - c.end, 4), fix(1 - c.start, 4)]; c.offset = -c.offset; }
      if (d.elevation) d.elevation = d.elevation.map((k) => ({ ...k, t: fix(1 - k.t, 4) })).reverse();
      this.sel = null;
    });
  }
  remove(sel = this.sel) {
    if (!sel) return;
    if (sel.kind === 'prop') { this.edit((d) => { d.props.splice(sel.i, 1); this.sel = null; }); return; }
    if (this.def.spline.length <= MIN_POINTS) { this.toast(`A course needs at least ${MIN_POINTS} points`); return; }
    this.edit((d) => {
      if (sel.i === 0) { this._makeStart(d, 1); d.spline.pop(); } else d.spline.splice(sel.i, 1);
      this.sel = null;
    });
  }
  _select(sel) { this.sel = sel; this.lastKey = null; this._sync(); this.draw(); }
  _setTool(t) { this.tool = t; this._sync(); this.draw(); }

  save() {
    if (!this._ok()) return false;
    this.def.name = this.def.name.trim();
    const kept = this.game.custom.save(this.def);
    this.toast(kept ? `Saved "${this.def.name}". It's in the track list.` : 'Browser storage is full or blocked. Saved until you close this tab; export it to keep it.');
    this._sync(); return true;
  }
  race() { if (this._ok()) this.game.raceDraft(clone(this.def)); }
  _ok() {
    const e = this.check.errors[0];
    if (e) this.toast(`Fix this first: ${this._plain(e)}`);
    return !e;
  }
  _plain(e) {
    if (/^track\.name:/.test(e)) return 'Give the track a name.';
    if (/^track\.description:/.test(e)) return 'Give the track a description.';
    if (/duplicate point/.test(e)) return 'Two control points are in the same place.';
    return e;
  }
  get saved() { const i = this.game.custom.find(this.def); return i >= 0 && JSON.stringify(this.game.custom.list[i]) === JSON.stringify(this.def); }

  // ---- interface ----
  _build() {
    const ui = (this.ui = {});
    const top = el('div', 'ed-top');
    ui.tools = TOOLS.map(([id, label, tip], i) => { const b = btn('chip', label, () => this._setTool(id), `${tip} (${i + 1})`); b.dataset.tool = id; return b; });
    ui.undo = btn('chip', 'UNDO', () => this.undo(), 'Undo (Ctrl+Z)'); ui.redo = btn('chip', 'REDO', () => this.undo(false), 'Redo (Ctrl+Shift+Z)');
    const tools = el('div', 'ed-group'); tools.setAttribute('role', 'group'); tools.setAttribute('aria-label', 'Tools'); tools.append(...ui.tools);
    const hist = el('div', 'ed-group'); hist.append(ui.undo, ui.redo);
    top.append(btn('btn', 'BACK', () => this.game.leaveEditor()), tools, hist);

    const stage = el('div', 'ed-stage'); this.stage = stage;
    const c = (this.canvas = el('canvas')); c.tabIndex = 0; c.setAttribute('aria-label', 'Track map. Use N and B to step through points, arrow keys to move the selection, Insert to add a point, Delete to remove.');
    ui.hint = el('p', 'ed-hint'); ui.toast = el('p', 'ed-toast'); ui.toast.setAttribute('role', 'status');
    const zoom = el('div', 'ed-zoom');
    zoom.append(btn('chip', '+', () => this._zoom(1.3), 'Zoom in'), btn('chip', '−', () => this._zoom(1 / 1.3), 'Zoom out'), btn('chip', 'FIT', () => this.fit(), 'Fit the course (F)'));
    stage.append(c, ui.hint, zoom, ui.toast);

    const side = el('aside', 'ed-side');
    const field = (label, node, out) => { const l = el('label', 'ed-field'); const h = el('span', '', label); if (out) h.append(out); l.append(h, node); return l; };
    const text = (key, max) => { const i = el('input'); i.type = 'text'; i.maxLength = max; i.spellcheck = false; i.addEventListener('input', () => this.edit((d) => { d[key] = i.value; }, key)); i.addEventListener('change', () => { this.lastKey = null; }); return i; };
    const range = (min, max, step, key, set) => { const i = el('input'); Object.assign(i, { type: 'range', min, max, step }); i.addEventListener('input', () => this.edit((d) => set(d, Number(i.value)), key)); i.addEventListener('change', () => { this.lastKey = null; }); return i; };
    const section = (title, ...n) => { const s = el('section'); s.append(el('h2', '', title), ...n); return s; };

    ui.name = text('name', 40); ui.desc = text('description', 140);
    ui.themes = THEMES.map((t) => { const b = btn('chip', t.name, () => this.edit((d) => { d.theme = { ...t.theme }; withBiome(d, t.biome); })); b.style.setProperty('--a', t.theme.fog); b.style.setProperty('--b', t.theme.water); return b; });
    const themes = el('div', 'ed-themes'); themes.append(...ui.themes);
    ui.colors = Object.fromEntries([['sky', 'Sky'], ['fog', 'Horizon'], ['sun', 'Sun'], ['water', 'Water']].map(([k]) => { const i = el('input'); i.type = 'color'; i.addEventListener('input', () => this.edit((d) => { d.theme[k] = i.value; }, `c-${k}`)); i.addEventListener('change', () => { this.lastKey = null; }); return [k, i]; }));
    const colors = el('div', 'ed-colors'); for (const [k, l] of [['sky', 'Sky'], ['fog', 'Horizon'], ['sun', 'Sun'], ['water', 'Water']]) colors.append(field(l, ui.colors[k]));
    ui.widthOut = el('b'); ui.ampOut = el('b'); ui.speedOut = el('b');
    ui.width = range(24, 90, 1, 'width', (d, v) => { d.width = v; });
    ui.amp = range(0.05, 2.6, 0.05, 'amp', (d, v) => { d.theme.waveAmp = v; }); ui.speed = range(0.3, 2.2, 0.05, 'speed', (d, v) => { d.theme.waveSpeed = v; });

    ui.selTitle = el('h2'); ui.offOut = el('b'); ui.sclOut = el('b'); ui.posOut = el('b');
    const prop = () => this.def.props[this.sel?.i];
    ui.pos = range(0, 0.999, 0.001, 'p-t', (d, v) => { prop().t = v; });
    ui.off = range(-1, 1, 0.01, 'p-off', (d, v) => { prop().offset = v; }); ui.scl = range(0.4, 3, 0.05, 'p-scl', (d, v) => { prop().scale = v; });
    ui.propBox = el('div'); ui.propBox.append(field('Along the course', ui.pos, ui.posOut), field('Left / right', ui.off, ui.offOut), field('Size', ui.scl, ui.sclOut));
    ui.start = btn('btn small', 'MAKE START LINE', () => this.setStart(this.sel.i));
    ui.del = btn('btn small', 'DELETE', () => this.remove());
    const selBtns = el('div', 'ed-row'); selBtns.append(ui.start, ui.del);
    ui.sel = el('section', 'ed-sel'); ui.sel.append(ui.selTitle, ui.propBox, selBtns);

    ui.stats = el('p', 'ed-stats'); ui.checks = el('ul', 'ed-checks');
    const dir = el('div', 'ed-row'); dir.append(btn('btn small', 'REVERSE DIRECTION', () => this.reverse()));
    const file = el('div', 'ed-file');
    file.append(btn('btn small', 'OPEN', () => this._openDialog()), btn('btn small', 'EXPORT', () => this._exportDialog()), btn('btn small', 'IMPORT', () => this._importDialog()));
    const body = el('div', 'ed-scroll');
    body.append(file, ui.sel, section('Track', field('Name', ui.name), field('Description', ui.desc), field('Course width', ui.width, ui.widthOut), dir),
      section('Theme', themes, colors, field('Wave height', ui.amp, ui.ampOut), field('Wave speed', ui.speed, ui.speedOut)), section('Check', ui.stats, ui.checks));
    ui.players = [1, 2, 3, 4].map((n) => { const b = btn('chip', `${n}P`, () => this._players(n), `${n} player${n > 1 ? 's' : ''}`); return b; });
    const pl = el('div', 'ed-players'); pl.append(...ui.players);
    ui.save = btn('btn', 'SAVE', () => this.save(), 'Save to this browser (Ctrl+S)'); ui.race = btn('btn primary', 'RACE IT', () => this.race());
    const act = el('div', 'ed-actions'); act.append(pl, ui.save, ui.race);
    side.append(body, act);
    this.root.replaceChildren(top, stage, side);

    c.addEventListener('pointerdown', (e) => this._down(e)); c.addEventListener('pointermove', (e) => this._move(e));
    c.addEventListener('pointerup', (e) => this._up(e)); c.addEventListener('pointercancel', (e) => this._up(e, true));
    c.addEventListener('pointerleave', () => { this.hover = null; this.draw(); });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('wheel', (e) => { e.preventDefault(); const p = this._at(e); this._zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0016), p.px, p.py); }, { passive: false });
    new ResizeObserver(() => { if (this.isOpen) { this._resize(); this.draw(); } }).observe(stage);
  }

  _players(n) { this.game.players = n; this.ui.players.forEach((b, i) => { b.classList.toggle('on', i + 1 === n); b.setAttribute('aria-pressed', String(i + 1 === n)); }); }

  /** Push the document into the controls, leaving alone whatever is being typed in. */
  _sync() {
    const { ui, def: d, check, sel } = this, set = (i, v) => { if (i !== document.activeElement || i.type !== 'text') i.value = v; };
    const on = (b, v) => { b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v)); };
    ui.tools.forEach((b) => on(b, b.dataset.tool === this.tool));
    ui.undo.disabled = !this.undoStack.length; ui.redo.disabled = !this.redoStack.length;
    set(ui.name, d.name); set(ui.desc, d.description); set(ui.width, d.width); set(ui.amp, d.theme.waveAmp); set(ui.speed, d.theme.waveSpeed);
    for (const k in ui.colors) set(ui.colors[k], String(d.theme[k]).toLowerCase());
    ui.widthOut.textContent = `${fix(d.width, 1)} m`; ui.ampOut.textContent = d.theme.waveAmp.toFixed(2); ui.speedOut.textContent = `${d.theme.waveSpeed.toFixed(2)}x`;
    const biome = biomeOf(d); ui.themes.forEach((b, i) => on(b, THEMES[i].biome === biome && THEMES[i].theme.sky === d.theme.sky && THEMES[i].theme.fog === d.theme.fog));
    ui.sel.hidden = !sel;
    if (sel) {
      const p = sel.kind === 'prop' ? d.props[sel.i] : null;
      ui.propBox.hidden = !p; ui.start.hidden = !!p || sel.i === 0;
      ui.selTitle.textContent = p ? p.type : `Point ${sel.i + 1}${sel.i ? '' : ' (start line)'}`;
      if (p) {
        set(ui.pos, p.t); set(ui.off, p.offset); set(ui.scl, p.scale); ui.posOut.textContent = `${Math.round(p.t * (this.track?.length || 0))} m`;
        ui.offOut.textContent = Math.abs(p.offset) < 0.005 ? 'centre' : `${Math.round(Math.abs(p.offset) * 100)}% ${p.offset < 0 ? 'left' : 'right'}`; ui.sclOut.textContent = `${p.scale.toFixed(2)}x`;
      }
    }
    const t = check.track;
    ui.stats.textContent = t ? `${Math.round(t.length).toLocaleString()} m, about ${Math.round(t.length / 46)} s a lap. ${d.spline.length} points, ${d.props.length} props.` : '';
    const item = (cls, s) => el('li', cls, s);
    ui.checks.replaceChildren(...check.errors.slice(0, 6).map((e) => item('bad', this._plain(e))), ...check.warnings.map((w) => item('warn', w)), ...(check.errors.length || check.warnings.length ? [] : [item('good', 'Ready to race')]));
    ui.race.classList.toggle('off', !!check.errors.length); ui.save.classList.toggle('off', !!check.errors.length);
    ui.save.textContent = this.saved ? 'SAVED' : 'SAVE';
    const [tap, del] = this.game.touch.likely ? ['Tap', 'To delete, select it and use the side panel.'] : ['Click', 'Right-click deletes.'];
    ui.hint.textContent = this.tool === 'point' ? `${tap} water to add a point. Drag points to shape the course. ${del}` : `${tap} the course to place a ${this.tool}. Drag to move it. ${del}`;
  }

  toast(text) { const t = this.ui.toast; t.textContent = text; t.classList.add('in'); clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => t.classList.remove('in'), 3600); }

  // ---- dialogs ----
  _dialog(title, ...nodes) {
    this._closeDialog();
    const back = el('div', 'ed-modal'), box = el('div', 'dialog wide');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
    box.append(el('h1', '', title), ...nodes); back.append(box);
    back.addEventListener('pointerdown', (e) => { if (e.target === back) this._closeDialog(); });
    this.dialog = back; this.returnTo = document.activeElement; this.root.append(back);
    // Keep Tab inside the dialog.
    back.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const f = [...box.querySelectorAll('button, textarea, input:not([hidden])')], i = f.indexOf(document.activeElement);
      if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f.at(e.shiftKey ? -1 : 0).focus(); }
    });
    (box.querySelector('textarea, button'))?.focus();
  }
  _closeDialog() { if (!this.dialog) return; this.dialog.remove(); this.dialog = null; this.returnTo?.focus?.({ preventScroll: true }); }

  _openDialog() {
    const g = this.game, pick = (make) => () => { this._closeDialog(); this.load(make()); };
    const saved = el('div', 'ed-list');
    const fill = () => {
      saved.replaceChildren(...g.custom.list.map((def) => {
        const row = el('div', 'ed-item'), del = btn('btn small', 'DELETE', () => {
          if (!del.dataset.sure) { del.dataset.sure = '1'; del.textContent = 'REALLY DELETE?'; return; }
          g.custom.remove(def); fill(); this._sync();
        });
        row.append(btn('btn small grow', def.name, pick(() => def)), del); return row;
      }));
      if (!g.custom.list.length) saved.append(el('p', 'hint', 'Nothing saved yet.'));
    };
    fill();
    const fresh = el('div', 'ed-row');
    fresh.append(btn('btn small primary', 'BLANK OVAL', pick(blankTrack)), ...g.content.tracks.map((d) => btn('btn small', d.name, pick(() => copyOf(d, `${d.name} Remix`)))));
    if (g.content.randomTrack) fresh.append(btn('btn small', 'RANDOM', pick(() => copyOf(g.content.randomTrack(Math.floor(Math.random() * 1e6))))));
    this._dialog('OPEN A TRACK', el('h2', '', 'Start from'), fresh, el('h2', '', 'Your saved tracks'), saved, el('p', 'hint', 'Undo brings back the track you have open now.'), btn('btn', 'CANCEL', () => this._closeDialog()));
  }

  _exportDialog() {
    const json = toJson(this.def), area = el('textarea'); area.value = json; area.readOnly = true; area.spellcheck = false; area.setAttribute('aria-label', 'Track JSON');
    const copy = btn('btn primary', 'COPY', async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(json); ok = true; } catch { area.focus(); area.select(); ok = document.execCommand('copy'); }
      copy.textContent = ok ? 'COPIED' : 'PRESS CTRL+C';
    });
    const down = btn('btn', 'DOWNLOAD', () => {
      const a = el('a'), url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      a.href = url; a.download = `${this.def.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'track'}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    });
    const foot = el('div', 'foot'); foot.append(copy, down, btn('btn', 'CLOSE', () => this._closeDialog()));
    const bits = [area]; if (this.check.errors.length) bits.unshift(el('p', 'ed-error', 'This track still has problems, so it won\'t import until they are fixed.'));
    this._dialog('EXPORT', ...bits, foot); area.select();
  }

  _importDialog() {
    const area = el('textarea'), err = el('p', 'ed-error'), pick = el('input'); area.placeholder = 'Paste track JSON here'; area.spellcheck = false; area.setAttribute('aria-label', 'Track JSON'); err.setAttribute('role', 'alert');
    pick.type = 'file'; pick.accept = '.json,application/json,text/plain'; pick.hidden = true;
    pick.addEventListener('change', async () => { if (pick.files[0]) { area.value = await pick.files[0].text(); go(); } pick.value = ''; });
    const go = () => { const m = this.importText(area.value); if (m) err.textContent = m; else { this._closeDialog(); this.toast(`Imported "${this.def.name}". Save it to keep it.`); } };
    const foot = el('div', 'foot'); foot.append(btn('btn primary', 'IMPORT', go), btn('btn', 'OPEN A FILE', () => pick.click()), btn('btn', 'CANCEL', () => this._closeDialog()));
    this._dialog('IMPORT', area, pick, err, foot);
  }
  /** Returns an error message, or '' after loading the track. */
  importText(text) {
    let def;
    try { def = fromJson(text); } catch (e) { return e.message; }
    if (Array.isArray(def) && def.length === 1) [def] = def;
    const { errors } = inspect(def, this.game.content.validateTrack);
    if (errors.length) return `This track can't be used:\n${errors.slice(0, 5).join('\n')}${errors.length > 5 ? `\n...and ${errors.length - 5} more` : ''}`;
    // A fresh id, so an import never overwrites a saved track.
    def.id = newId(biomeOf(def)); this.load(def); return '';
  }

  // ---- map ----
  _resize() {
    const r = this.stage.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2), first = !this.w;
    this.w = r.width; this.h = r.height; this.canvas.width = Math.max(1, Math.round(r.width * k)); this.canvas.height = Math.max(1, Math.round(r.height * k)); this.dpr = k;
    if (first) this.fit();
  }
  fit() {
    if (!this.track || !this.w) return;
    const b = this.track.bounds, m = this.track.width + 30;
    this.view = { x: b.cx, z: b.cz, s: clamp(Math.min(this.w / (b.maxX - b.minX + m * 2), (this.h - 60) / (b.maxZ - b.minZ + m * 2)), 0.05, 6) }; this.draw();
  }
  _zoom(k, px = this.w / 2, py = this.h / 2) {
    const v = this.view, s = clamp(v.s * k, 0.05, 8), x = (px - this.w / 2) / v.s + v.x, z = (py - this.h / 2) / v.s + v.z;
    this.view = { s, x: x - (px - this.w / 2) / s, z: z - (py - this.h / 2) / s }; this.draw();
  }
  _sx(x) { return (x - this.view.x) * this.view.s + this.w / 2; }
  _sy(z) { return (z - this.view.z) * this.view.s + this.h / 2; }
  _at(e) {
    const r = this.canvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    return { px, py, x: (px - this.w / 2) / this.view.s + this.view.x, z: (py - this.h / 2) / this.view.s + this.view.z };
  }
  _hit(p, touch) {
    const near = (list, kind, extra) => {
      let best = null, bd = Infinity;
      list.forEach(([x, z, r = 0], i) => { const d = Math.hypot(this._sx(x) - p.px, this._sy(z) - p.py); if (d < Math.max(r * this.view.s, touch ? 22 : 12) + extra && d < bd) { bd = d; best = { kind, i }; } });
      return best;
    };
    const props = this.def.props.map((o) => { const w = this._propAt(o); return [w.x, w.z, o.type === 'ramp' ? 5 * o.scale : 0]; });
    const a = near(this.def.spline, 'point', 0), b = near(props, 'prop', 0);
    return this.tool === 'point' ? a || b : b;
  }
  /** Barriers and some storm eyes sit on a hidden path; everything else is placed across the course. */
  _propAt(o) {
    const t = this.track, s = o.t * t.length, c = o.shortcut && o.type !== 'activator' && t.shortcuts.find((q) => q.id === o.shortcut);
    return t.at(s, c ? c.side * c.centre(s) + o.offset * c.hw : o.offset * t.half);
  }

  _down(e) {
    if (this.drag || !this.track) return;
    this.canvas.focus({ preventScroll: true }); this.canvas.setPointerCapture(e.pointerId);
    const p = this._at(e), hit = this._hit(p, e.pointerType === 'touch');
    if (e.button === 2) { if (hit) this.remove(hit); return; }
    this.drag = { id: e.pointerId, hit: e.button === 0 ? hit : null, px: p.px, py: p.py, vx: this.view.x, vz: this.view.z, moved: false, add: e.button === 0 && !hit };
    if (hit && e.button === 0) this._select(hit);
  }
  _move(e) {
    const p = this._at(e), D = this.drag;
    if (!D || e.pointerId !== D.id) { this.hover = { ...p, hit: this.track && this._hit(p) }; this.canvas.style.cursor = this.hover.hit ? 'grab' : 'crosshair'; this.draw(); return; }
    if (!D.moved && Math.hypot(p.px - D.px, p.py - D.py) < 4) return;
    D.moved = true; this.canvas.style.cursor = 'grabbing'; this.hover = null;
    if (!D.hit) { this.view.x = D.vx - (p.px - D.px) / this.view.s; this.view.z = D.vz - (p.py - D.py) / this.view.s; this.draw(); return; }
    this.edit((d) => { if (D.hit.kind === 'point') d.spline[D.hit.i] = [round(p.x) || 0, round(p.z) || 0]; else this._placeProp(d.props[D.hit.i], p.x, p.z); }, 'drag');
  }
  _up(e, cancelled) {
    const D = this.drag; if (!D || e.pointerId !== D.id) return;
    this.drag = null; this.lastKey = null; this.canvas.style.cursor = 'crosshair';
    if (D.moved || !D.add || cancelled) return;
    const p = this._at(e);
    if (this.tool === 'point') this._addPoint(p.x, p.z);
    else if (Math.abs(this.track.locate(p.x, p.z).lat) > this.track.half + 14 / this.view.s || this.track.distance(p.x, p.z) > this.track.half + 14 / this.view.s) { this._select(null); this.toast('Click on the course to place that'); }
    else this._addProp(this.tool, p.x, p.z);
  }

  _key(e) {
    if (!this.isOpen) return;
    const t = e.target, ctrl = e.ctrlKey || e.metaKey, typing = t.matches?.('input[type=text], textarea');
    if (e.key === 'Escape') {
      e.preventDefault();
      if (this.dialog) this._closeDialog(); else if (typing) t.blur(); else if (this.sel) this._select(null); else this.game.leaveEditor();
      return;
    }
    if (ctrl && e.code === 'KeyS') { e.preventDefault(); if (!this.dialog && !e.repeat) this.save(); return; }
    if (typing || this.dialog) return;
    if (ctrl) {
      if (e.code === 'KeyZ') { e.preventDefault(); this.undo(!e.shiftKey); } else if (e.code === 'KeyY') { e.preventDefault(); this.undo(false); }
      return;
    }
    if (e.altKey || t.matches?.('input')) return;       // sliders keep their arrow keys
    const n = Number(e.key);
    if (n >= 1 && n <= TOOLS.length) { this._setTool(TOOLS[n - 1][0]); return; }
    const { sel } = this, dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.remove(); }
    else if (e.code === 'KeyF') this.fit();
    else if (e.key === '+' || e.key === '=') this._zoom(1.2); else if (e.key === '-') this._zoom(1 / 1.2);
    else if (e.code === 'KeyN' || e.code === 'KeyB') {
      const kind = this.tool === 'point' ? 'point' : 'prop', len = kind === 'point' ? this.def.spline.length : this.def.props.length, step = e.code === 'KeyN' ? 1 : -1;
      if (len) this._select({ kind, i: sel?.kind === kind ? (sel.i + step + len) % len : 0 });
    } else if (e.key === 'Insert' && this.track) {
      const L = this.track.length, i = sel?.kind === 'point' ? sel.i : 0;
      if (this.tool === 'point') { const w = this.track.at((this.ps[i] + (this.ps[i + 1] ?? L)) / 2); this._addPoint(w.x, w.z); }
      else { const w = this.track.at(((sel?.kind === 'prop' ? this.def.props[sel.i].t : 0) + 0.05) * L); this._addProp(this.tool, w.x, w.z); }
    } else if (dir && sel) {
      e.preventDefault(); const k = e.shiftKey ? 20 : 4;
      this.edit((d) => {
        if (sel.kind === 'point') { const p = d.spline[sel.i]; d.spline[sel.i] = [p[0] + dir[0] * k, p[1] + dir[1] * k]; }
        else { const p = d.props[sel.i]; p.t = fix(wrap01(p.t + (dir[0] * k) / this.track.length), 4) % 1; p.offset = fix(clamp(p.offset + (dir[1] * k) / 40, -1, 1), 2); }
      }, `nudge-${sel.kind}-${sel.i}`);
    }
  }

  draw() { if (this.isOpen && !this.queued) { this.queued = true; requestAnimationFrame(() => { this.queued = false; if (this.isOpen) this._paint(); }); } }

  _paint() {
    const c = this.canvas.getContext('2d'), { w, h, def, track: t, view: v, sel } = this;
    if (!w || !t) return;
    const X = (x) => this._sx(x), Y = (z) => this._sy(z), s = v.s;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.fillStyle = '#06162e'; c.fillRect(0, 0, w, h);
    // Grid at a round number of metres.
    const grid = [10, 25, 50, 100, 250, 500, 1000].find((g) => g * s > 46) || 2000;
    c.lineWidth = 1; c.beginPath();
    for (let x = Math.ceil((v.x - w / 2 / s) / grid) * grid; X(x) < w; x += grid) { c.moveTo(X(x), 0); c.lineTo(X(x), h); }
    for (let z = Math.ceil((v.z - h / 2 / s) / grid) * grid; Y(z) < h; z += grid) { c.moveTo(0, Y(z)); c.lineTo(w, Y(z)); }
    c.strokeStyle = 'rgba(140, 190, 255, .09)'; c.stroke();
    // Course.
    // Hidden paths, under the course they leave and rejoin.
    c.lineJoin = c.lineCap = 'round';
    for (const q of t.shortcuts) {
      const o = {}; c.beginPath(); for (let k = q.s0; k <= q.s1; k += 6) { t.at(k, q.side * q.centre(k), o); c.lineTo(X(o.x), Y(o.z)); }
      c.strokeStyle = COLOR.activator; c.lineWidth = q.hw * 2 * s + 4; c.stroke(); c.strokeStyle = def.theme.water; c.lineWidth = q.hw * 2 * s; c.stroke();
    }
    const skip = Math.max(1, Math.floor(5 / (t.ds * s))), path = new Path2D();   // a vertex every 5 px is plenty
    for (let i = 0; i < t.n; i += skip) path[i ? 'lineTo' : 'moveTo'](X(t.x[i]), Y(t.z[i])); path.closePath();
    c.lineJoin = c.lineCap = 'round';
    c.strokeStyle = 'rgba(190, 225, 255, .75)'; c.lineWidth = t.width * s + 4; c.stroke(path);
    c.strokeStyle = def.theme.water; c.lineWidth = t.width * s; c.stroke(path);
    c.strokeStyle = 'rgba(255, 255, 255, .16)'; c.stroke(path);
    if (this.check.tight) {
      c.strokeStyle = 'rgba(255, 60, 50, .75)'; c.lineWidth = Math.max(4, t.width * s * 0.5); c.beginPath();
      for (let i = 0; i < t.n; i++) if (this.check.tight[i]) { const j = (i + 1) % t.n; c.moveTo(X(t.x[i]), Y(t.z[i])); c.lineTo(X(t.x[j]), Y(t.z[j])); }
      c.stroke();
    }
    c.setLineDash([6, 8]); c.strokeStyle = 'rgba(255, 255, 255, .55)'; c.lineWidth = 1.5; c.stroke(path); c.setLineDash([]);
    // Direction arrows.
    const each = Math.max(70, 80 / s), o = {}; c.fillStyle = 'rgba(255, 255, 255, .85)';
    for (let q = each / 2; q < t.length; q += each) { t.at(q, 0, o); c.save(); c.translate(X(o.x), Y(o.z)); c.rotate(Math.atan2(o.tz, o.tx)); c.beginPath(); c.moveTo(7, 0); c.lineTo(-5, -5); c.lineTo(-5, 5); c.fill(); c.restore(); }
    // Start line.
    const a = t.at(0, -t.half), b = t.at(0, t.half);
    c.lineCap = 'butt'; c.lineWidth = 7; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(X(a.x), Y(a.z)); c.lineTo(X(b.x), Y(b.z)); c.stroke();
    c.setLineDash([5, 5]); c.strokeStyle = '#06162e'; c.lineWidth = 4; c.stroke(); c.setLineDash([]);
    // Waterfalls, storm eyes and Ring Master's rings. Shown, not editable: they come from the JSON.
    for (const f of t.falls) { const p = t.at(f.s0, -t.half, {}), q = t.at(f.s0, t.half, {}); c.strokeStyle = '#8fe6ff'; c.lineWidth = 6; c.beginPath(); c.moveTo(X(p.x), Y(p.z)); c.lineTo(X(q.x), Y(q.z)); c.stroke(); }
    c.strokeStyle = COLOR.eye; c.lineWidth = 3;
    for (const e of def.collectables || []) { const p = this._propAt(e); c.beginPath(); c.arc(X(p.x), Y(p.z), 5, 0, 7); c.stroke(); }
    c.strokeStyle = COLOR.ring; for (const e of placeRings(t)) { const q = Math.max(7, e.r * s), f = Math.cos(e.yaw) * q, g = Math.sin(e.yaw) * q; c.setLineDash(e.raised ? [4, 3] : []); c.beginPath(); c.moveTo(X(e.x) - f, Y(e.z) + g); c.lineTo(X(e.x) + f, Y(e.z) - g); c.stroke(); } c.setLineDash([]);
    // Props.
    def.props.forEach((p, i) => {
      const q = this._propAt(p), x = X(q.x), y = Y(q.z), on = sel?.kind === 'prop' && sel.i === i, k = clamp(num(p.scale), 0.3, 4);
      c.save(); c.translate(x, y); c.rotate(Math.atan2(q.tz, q.tx)); c.fillStyle = p.tier === 'red' ? RED_TIER : COLOR[p.type]; c.strokeStyle = on ? '#fff' : '#04101f'; c.lineWidth = on ? 3 : 1.5;
      if (p.type === 'ramp') {
        const L = Math.max(16, 15 * k * s), W = Math.max(11, 10 * k * s);
        c.beginPath(); c.rect(-L / 2, -W / 2, L, W); c.fill(); c.stroke(); c.fillStyle = '#04101f'; c.beginPath(); c.moveTo(L * 0.3, 0); c.lineTo(-L * 0.12, -W * 0.3); c.lineTo(-L * 0.12, W * 0.3); c.fill();
      } else if (p.type === 'arch') {
        const W = Math.max(14, (t.width + 4) * k) * s;
        c.beginPath(); c.moveTo(0, -W / 2); c.lineTo(0, W / 2); c.lineWidth = on ? 8 : 6; c.strokeStyle = on ? '#fff' : '#04101f'; c.stroke(); c.lineWidth = 4; c.strokeStyle = COLOR.arch; c.stroke();
        c.lineWidth = 1.5; for (const e of [-1, 1]) { c.beginPath(); c.arc(0, (e * W) / 2, 5, 0, 7); c.fill(); }
        c.beginPath(); c.rect(-6, -6, 12, 12); c.fill(); c.strokeStyle = on ? '#fff' : '#04101f'; c.lineWidth = on ? 3 : 1.5; c.stroke();
      } else { c.beginPath(); c.arc(0, 0, Math.max(6, (p.type === 'rock' ? 2.6 : 0.9) * k * s), 0, 7); c.fill(); c.stroke(); }
      c.restore();
    });
    // Control points.
    const faint = this.tool !== 'point';
    c.globalAlpha = faint ? 0.35 : 1; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 13px "Barlow Condensed", "Arial Narrow", sans-serif';
    def.spline.forEach(([x, z], i) => {
      const on = sel?.kind === 'point' && sel.i === i;
      c.beginPath(); c.arc(X(x), Y(z), on ? 11 : 9, 0, 7); c.fillStyle = on ? '#fff' : i ? '#ff7a2b' : '#28f0c0'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#04101f'; c.stroke();
      c.fillStyle = '#04101f'; c.fillText(String(i + 1), X(x), Y(z) + 0.5);
    });
    c.globalAlpha = 1;
    // Where a click would land.
    const H = this.hover;
    if (H && !H.hit && !this.drag) {
      if (this.tool === 'point') { c.beginPath(); c.arc(H.px, H.py, 8, 0, 7); c.strokeStyle = 'rgba(255, 170, 110, .9)'; c.lineWidth = 2; c.stroke(); }
      else if (t.distance(H.x, H.z) < t.half + 14 / s) { const g = {}; this._placeProp(g, H.x, H.z); const q = this._propAt(g); c.beginPath(); c.arc(X(q.x), Y(q.z), 9, 0, 7); c.strokeStyle = COLOR[this.tool]; c.lineWidth = 3; c.stroke(); }
    }
    // Scale bar.
    c.strokeStyle = c.fillStyle = 'rgba(200, 222, 250, .8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(18, h - 24); c.lineTo(18, h - 18); c.lineTo(18 + grid * s, h - 18); c.lineTo(18 + grid * s, h - 24); c.stroke();
    c.textAlign = 'left'; c.font = '600 15px "Barlow Condensed", "Arial Narrow", sans-serif'; c.fillText(`${grid} m`, 18, h - 36);
  }
}
const num = (v) => (Number.isFinite(v) ? v : 1);
