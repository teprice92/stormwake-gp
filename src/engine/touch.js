import { clamp } from './util.js';
import { placeRect } from './hud.js';
import { readStore, writeStore } from './customTracks.js';

const STORE = 'stormwake.touch';
export const TOUCH_MODES = ['auto', 'on', 'off'];
const THROW = 62;           // thumb travel from centre to full lock, in px at scale 1
const REACH = 1.5;          // a press this many radii from a pedal still counts as that pedal
const COARSE = matchMedia('(pointer: coarse)');
// Phones only. A tablet held upright has room for the game.
const UPRIGHT = matchMedia('(orientation: portrait) and (max-width: 600px) and (pointer: coarse)');

const steerCurve = (d) => { const a = Math.max(0, Math.abs(d) - 0.06) / 0.94; return Math.sign(d) * a ** 1.3; };
const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; };

/**
 * On-screen controls for player 1, plus the rotate hint for phones held upright.
 *
 * Left thumb: a steering slider. Pressed on the pad it reads where the thumb is; pressed elsewhere in the
 * lower left, the pad comes to the thumb. Sliding past the end drags the pad along, so reversing is instant.
 * Right thumb: BRAKE, GAS, BOOST and JUMP. The thumb can roll from one to another without lifting.
 */
export class Touch {
  constructor(root, rotate, game) {
    this.root = root; this.rotate = rotate; this.game = game;
    const saved = readStore(STORE); this.mode = TOUCH_MODES.includes(saved) ? saved : 'auto';
    this.fingers = new Map();                       // pointerId -> what that finger is doing
    this.state = { throttle: 0, brake: 0, steer: 0, boost: false, jump: false, reset: false, back: false };
    this.lastTouch = false; this.padInUse = false; this.view = 'none';
    root.innerHTML = `
      <div class="t-zone t-left"><div class="t-pad"><i></i><i></i><div class="t-knob"></div></div></div>
      <div class="t-zone t-right"><div class="t-pedals">
        <div class="t-btn t-boost" data-pedal="boost"><b>BOOST</b></div>
        <div class="t-btn t-jump" data-pedal="jump"><b>JUMP</b></div>
        <div class="t-btn t-brake" data-pedal="brake"><b>BRAKE</b></div>
        <div class="t-btn t-gas" data-pedal="gas"><b>GAS</b></div></div></div>
      <div class="t-top">
        <button type="button" tabindex="-1" class="t-btn" data-hold="back" aria-label="Look back (hold)"><b>LOOK</b></button>
        <button type="button" tabindex="-1" class="t-btn" data-act="pause" aria-label="Pause"><b class="t-bars"></b></button>
        <button type="button" tabindex="-1" class="t-btn" data-hold="reset" aria-label="Respawn"><b>RESET</b></button></div>`;
    const $ = (s) => root.querySelector(s);
    this.pad = $('.t-pad'); this.knob = $('.t-knob'); this.boostEl = $('.t-boost'); this.jumpEl = $('.t-jump');
    this.pedals = [...root.querySelectorAll('[data-pedal]')]; this.holds = [...root.querySelectorAll('[data-hold]')];

    root.addEventListener('pointerdown', (e) => this._down(e));
    addEventListener('pointermove', (e) => this._move(e));
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => this._up(e.pointerId));
    addEventListener('blur', () => this.release());
    // A screen reader's or keyboard's click has no pointer behind it.
    $('[data-act=pause]').addEventListener('click', (e) => { if (!e.detail) game.pause(); });

    addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') { this.lastTouch = true; if (game.state === 'race') this.padInUse = false; }   // the pad was put down
      else if (e.pointerType === 'mouse') this.lastTouch = false;
    }, true);
    addEventListener('gamepadconnected', () => { this.padInUse = true; });

    // Zoom, long-press menus and scrolling. CSS touch-action covers most of it; iOS needs these as well.
    const stop = (e) => { if (e.cancelable) e.preventDefault(); };
    root.addEventListener('touchstart', stop, { passive: false });
    document.addEventListener('touchmove', (e) => { if (game.state === 'race' || e.touches.length > 1) stop(e); }, { passive: false });
    for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, stop, { passive: false });
    document.addEventListener('contextmenu', (e) => { if (game.state === 'race' && this.likely) stop(e); });

    const go = rotate.querySelector('button');
    go.hidden = !(game.fullscreen.supported && screen.orientation?.lock);
    go.addEventListener('click', () => { if (game.fullscreen.on) this.lockLandscape(); else game.toggleFullscreen(); });
  }

  /** Is this a device people touch? A laptop with a touch screen counts only once it is touched. */
  get likely() { return this.lastTouch || (COARSE.matches && navigator.maxTouchPoints > 0); }
  /** Will player 1 be offered the on-screen controls in a race? Menus use this for their wording. */
  get offered() { return this.mode === 'on' || (this.mode === 'auto' && this.likely); }
  get upright() { return UPRIGHT.matches; }

  /** 'full', 'pause' (only the pause button, so a phone with controls OFF can still open the menu) or 'none'. */
  _wanted() {
    if (this.game.state !== 'race') return 'none';
    if (this.mode === 'on') return 'full';
    if (!this.likely) return 'none';
    if (this.mode === 'off') return 'pause';
    return this.padInUse ? 'none' : 'full';
  }
  cycle() {
    this.mode = TOUCH_MODES[(TOUCH_MODES.indexOf(this.mode) + 1) % TOUCH_MODES.length];
    writeStore(STORE, this.mode);
  }
  /** Browsers allow this in fullscreen or an installed app only, and iOS not at all. */
  lockLandscape() {
    if (!this.likely) return;
    try { screen.orientation?.lock?.('landscape')?.catch(() => {}); } catch { /* not allowed here */ }
  }

  /** Every frame, before input is read. */
  update() {
    const g = this.game;
    if (this.rotate.hidden === this.upright) this.rotate.hidden = !this.upright;
    if (this.upright && g.state === 'race') g.pause();
    const pad = g.input.playerPad(0, g.players);
    if (!pad) this.padInUse = false; else if (pad.active) this.padInUse = true;
    const view = this._wanted();
    if (view !== this.view) {
      this.view = view; this.release();
      this.root.hidden = view === 'none'; this.root.classList.toggle('only-pause', view === 'pause');
    }
    if (g.state === 'race') g.huds[0].touch(view === 'full');       // left alone in the pause menu, so nothing jumps
    if (view !== 'full') return;
    const m = Math.ceil(g.race.humans[0].boat.boost * 100);
    if (m !== this.meter) { this.meter = m; this.boostEl.style.setProperty('--m', `${m}%`); for (const el of [this.boostEl, this.jumpEl]) el.classList.toggle('armed', m > 0); }
  }

  /** Fit the controls into player 1's part of the screen: `rect` in 0..1, the screen `W` by `H`. */
  place(rect, W, H) {
    const [, , w, h] = rect;
    placeRect(this.root, rect);
    this.k = clamp(Math.min((h * H) / 390, (w * W) / 740), 0.58, 1.3);
    this.root.style.setProperty('--k', `${this.k}px`);
    this.root.classList.toggle('split', w * h < 0.99);
  }

  // ---- fingers ----
  _down(e) {
    if (e.pointerType === 'mouse' && e.button) return;
    const t = e.target, hold = t.closest('[data-hold]');
    if (t.closest('[data-act=pause]')) { this.game.pause(); return; }
    let f;
    if (hold) f = { kind: 'hold', name: hold.dataset.hold };
    else if (t.closest('.t-left')) {
      if ([...this.fingers.values()].some((o) => o.kind === 'steer')) return;
      const p = box(this.pad), on = Math.abs(e.clientX - p.x) < p.w / 2 + 12 && Math.abs(e.clientY - p.y) < p.h / 2 + 12;
      f = { kind: 'steer', home: p, cx: on ? p.x : e.clientX, cy: on ? p.y : e.clientY };
    } else if (t.closest('.t-right')) f = { kind: 'pedal', name: null, spots: this.pedals.map((el) => ({ name: el.dataset.pedal, ...box(el) })) };
    if (!f) return;
    this.fingers.set(e.pointerId, f);
    this._move(e);
  }

  _move(e) {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    if (f.kind === 'steer') {
      const R = THROW * this.k, d = e.clientX - f.cx;
      if (Math.abs(d) > R) f.cx = e.clientX - Math.sign(d) * R;
      f.d = clamp(d / R, -1, 1);
      this.pad.style.transform = `translate(${f.cx - f.home.x}px, ${f.cy - f.home.y}px)`;
      this.knob.style.transform = `translate(${f.d * R}px, 0)`;
    } else if (f.kind === 'pedal') {
      // Off every pedal, keep the last one: thumbs drift.
      let best = REACH; const was = f.name;
      for (const s of f.spots) { const q = Math.hypot(e.clientX - s.x, e.clientY - s.y) / (s.w / 2); if (q < best) { best = q; f.name = s.name; } }
      // Rolled from BOOST onto JUMP: the rockets stay lit through the hop, which is what steers it.
      if (f.name !== was) f.lit = f.name === 'jump' && was === 'boost';
    }
    this._sync();
  }

  _up(id) {
    const f = this.fingers.get(id);
    if (!f) return;
    this.fingers.delete(id);
    if (f.kind === 'steer') this.pad.style.transform = this.knob.style.transform = '';
    this._sync();
  }

  release() { for (const id of [...this.fingers.keys()]) this._up(id); }

  _sync() {
    const s = this.state, all = [...this.fingers.values()], has = (n) => all.some((f) => f.name === n);
    const steer = all.find((f) => f.kind === 'steer');
    s.steer = steer ? steerCurve(steer.d) : 0;
    s.jump = has('jump'); s.boost = has('boost') || all.some((f) => f.lit); s.brake = has('brake') ? 1 : 0;
    s.throttle = has('gas') || s.boost || s.jump ? 1 : 0;      // one thumb does both, so an empty meter must not cut the gas
    s.reset = has('reset'); s.back = has('back');
    for (const el of this.pedals) el.classList.toggle('down', has(el.dataset.pedal));
    for (const el of this.holds) el.classList.toggle('down', has(el.dataset.hold));
    this.pad.classList.toggle('down', !!steer);
  }
}
