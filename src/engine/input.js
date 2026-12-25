import { clamp } from './util.js';

const KEYS = {
  left: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], boost: ['ShiftLeft', 'Space'], jump: ['KeyE'], reset: ['KeyR'], back: ['KeyQ'] },
  right: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], boost: ['Enter', 'NumpadEnter', 'ShiftRight', 'ControlRight'], jump: ['Period', 'Numpad0'], reset: ['Backspace'], back: ['Slash'] },
};
const MENU = {
  KeyW: ['up', 0], KeyS: ['down', 0], KeyA: ['left', 0], KeyD: ['right', 0], Space: ['ok', 0], ShiftLeft: ['ok', 0],
  ArrowUp: ['up', 1], ArrowDown: ['down', 1], ArrowLeft: ['left', 1], ArrowRight: ['right', 1], Enter: ['ok', 1], NumpadEnter: ['ok', 1], ShiftRight: ['ok', 1],
  Escape: ['esc', -1], Backspace: ['back', -1], KeyR: ['alt', -1], Slash: ['alt', 1], KeyM: ['mute', -1], KeyV: ['split', -1], KeyP: ['pause', -1], KeyG: ['graphics', -1], KeyF: ['fullscreen', -1],
};
const GAME_KEYS = new Set([...Object.values(KEYS).flatMap((k) => Object.values(k).flat()), 'Tab']);
const dz = (v) => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86);

/** Keyboard, standard-mapping gamepads and the on-screen controls (touch.js), for driving and for menus. */
export class Input {
  constructor(onNav) {
    this.down = new Set(); this.muted = false;
    this.onNav = onNav;             // (action, source) where source is {kb: 0|1|-1} or {pad: i}
    this.padState = new Map();
    this.touch = null;              // on-screen controls for player 1, set by the game
    addEventListener('keydown', (e) => {
      if (this.muted || e.target.closest?.('input, textarea, select')) return;   // someone is typing
      if (e.metaKey || e.altKey || (e.ctrlKey && e.code !== 'ControlRight' && !e.code.startsWith('Arrow'))) return;
      if (GAME_KEYS.has(e.code) && e.code !== 'Tab') e.preventDefault();
      if (!e.repeat) this.down.add(e.code);
      const m = MENU[e.code];
      if (m && (!e.repeat || ['up', 'down', 'left', 'right'].includes(m[0]))) this.onNav(m[0], { kb: m[1] }, e.repeat);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => { this.down.clear(); this.onNav('blur', { kb: -1 }); });
  }

  pads() { return [...(navigator.getGamepads?.() || [])].filter((p) => p && p.connected && p.buttons.length > 9); }

  /** Pads go to the last players, so the keyboard is always there for the first ones. */
  padPlayer(j, players, pads = this.pads().length) { return Math.max(0, players - pads) + j; }

  /** The pad driving `player`, if any, and whether it is being used right now. */
  playerPad(player, players) {
    const all = this.pads(), pad = all.find((p, j) => this.padPlayer(j, players, all.length) === player);
    return pad && { pad, active: pad.buttons.some((b) => b.pressed || b.value > 0.5) || pad.axes.slice(0, 2).some((v) => Math.abs(v) > 0.5) };
  }

  label(player, players) {
    const n = this.pads().length, j = player - Math.max(0, players - n);
    const kb = player === 0 && this.touch?.offered ? 'TOUCH' : players === 1 ? 'WASD / ARROWS + SHIFT' : player === 0 ? 'WASD + SHIFT' : player === 1 ? 'ARROWS + ENTER' : null;
    if (j >= 0 && j < n) return kb ? `GAMEPAD or ${kb}` : 'GAMEPAD';
    return kb || 'CONNECT A GAMEPAD';
  }

  read(player, players) {
    const o = { throttle: 0, brake: 0, steer: 0, boost: false, jump: false, reset: false, back: false };
    const on = (l) => l.some((c) => this.down.has(c));
    const sets = players === 1 ? [KEYS.left, KEYS.right] : player === 0 ? [KEYS.left] : player === 1 ? [KEYS.right] : [];
    for (const k of sets) {
      if (on(k.up)) o.throttle = 1;
      if (on(k.down)) o.brake = 1;
      o.steer += (on(k.right) ? 1 : 0) - (on(k.left) ? 1 : 0);
      o.boost ||= on(k.boost); o.jump ||= on(k.jump); o.reset ||= on(k.reset); o.back ||= on(k.back);
    }
    if (player === 0 && this.touch) {              // all zero while the controls are hidden
      const t = this.touch.state;
      o.throttle = Math.max(o.throttle, t.throttle); o.brake = Math.max(o.brake, t.brake); o.steer += t.steer;
      o.boost ||= t.boost; o.jump ||= t.jump; o.reset ||= t.reset; o.back ||= t.back;
    }
    this.pads().forEach((p, j, all) => {
      if (this.padPlayer(j, players, all.length) !== player) return;
      const b = (i) => p.buttons[i]?.value || 0;
      o.throttle = Math.max(o.throttle, b(7), b(0));                 // RT or A
      o.brake = Math.max(o.brake, b(6), b(1));                       // LT or B
      o.steer += dz(p.axes[0] || 0) + b(15) - b(14);
      o.boost ||= b(2) > 0.5 || b(5) > 0.5;                          // X or RB
      o.jump ||= b(4) > 0.5;                                         // LB
      o.reset ||= b(8) > 0.5;                                        // View
      o.back ||= b(3) > 0.5;                                         // Y
    });
    o.steer = clamp(o.steer, -1, 1);
    return o;
  }

  /** Turn pad presses into menu events, with key repeat on directions. */
  pollMenus(now) {
    this.pads().forEach((p, j) => {
      const st = this.padState.get(p.index) || {}; this.padState.set(p.index, st);
      const x = p.axes[0] || 0, y = p.axes[1] || 0, b = (i) => !!p.buttons[i]?.pressed;
      const act = { up: b(12) || y < -0.6, down: b(13) || y > 0.6, left: b(14) || x < -0.6, right: b(15) || x > 0.6, ok: b(0), back: b(1), alt: b(3), pause: b(9) };
      for (const k in act) {
        if (act[k] && !st[k]) { st[k] = now + 380; this.onNav(k, { pad: j }); }
        else if (act[k] && ['up', 'down', 'left', 'right'].includes(k) && now > st[k]) { st[k] = now + 130; this.onNav(k, { pad: j }, true); }
        else if (!act[k]) st[k] = 0;
      }
    });
  }

  rumble(player, players, power) {
    this.pads().forEach((p, j, all) => {
      if (this.padPlayer(j, players, all.length) === player) p.vibrationActuator?.playEffect?.('dual-rumble', { duration: 90 + 160 * power, strongMagnitude: power, weakMagnitude: power * 0.6 })?.catch?.(() => {});
    });
  }
}
