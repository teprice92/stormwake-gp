// How a rival is shown: its emblem, the card that introduces it before the countdown, and the name that floats over its boat.
import * as THREE from 'three';
import { clamp, smooth } from './util.js';

const NS = 'http://www.w3.org/2000/svg';
/** One path each, in a 48 by 48 box. A rival with no emblem of its own gets the storm. */
const EMBLEMS = {
  fang: 'M10 9c3 5 8 7 14 7s11-2 14-7c1 9-2 13-5 15l-3 15-4-13h-4l-4 13-3-15c-3-2-6-6-5-15Z',
  hex: 'M24 6l15.6 9v18L24 42 8.4 33V15ZM24 14l-8.7 5v10l8.7 5 8.7-5V19Z',
  bolt: 'M28 5 11 27h10l-3 16 19-23H26Z',
  storm: 'M39 17C36 9 27 7 20 10c4-1 9 1 10 5-9-4-19 1-20 11 3-5 8-7 12-5-6 3-7 12-1 17-1-5 1-9 5-10 1 6 9 8 14 2-4 1-8-1-8-5 5 2 9-1 10-6-1 1-2 1-3-2Z',
  gear: 'M21 5h6l1 5 4 2 5-3 4 4-3 5 2 4 5 1v6l-5 1-2 4 3 5-4 4-5-3-4 2-1 5h-6l-1-5-4-2-5 3-4-4 3-5-2-4-5-1v-6l5-1 2-4-3-5 4-4 5 3 4-2ZM24 17a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z',
  eye: 'M3 24C10 14 17 10 24 10s14 4 21 14C38 34 31 38 24 38S10 34 3 24Zm21-9c-3 3-3 15 0 18 3-3 3-15 0-18Z',
};
const pathOf = (rival) => EMBLEMS[rival.emblem] || EMBLEMS.storm;

export function emblem(rival) {
  const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 48 48'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'emblem'); s.style.setProperty('--r', rival.boat.colors.accent);
  p.setAttribute('d', pathOf(rival)); p.setAttribute('fill-rule', 'evenodd'); s.append(p); return s;
}

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
/** The card. `had`: beaten before. One for the whole screen, however many play. */
export class RivalIntro {
  constructor(before, rival, track, { had, touch, onSkip }) {
    const box = (this.el = el('div', 'versus')); box.style.setProperty('--r', rival.boat.colors.accent);
    const who = el('div', 'v-who'), mark = el('div', 'v-mark'), id = el('div'); mark.append(emblem(rival));
    id.append(el('span', 'v-kind', `${had ? 'REMATCH' : 'RIVAL'} ON ${track.name.toUpperCase()}`), el('h1', '', rival.name.toUpperCase())); if (rival.title) id.append(el('em', '', rival.title));
    who.append(mark, id); box.append(who);
    if (rival.lines.intro) box.append(el('p', 'v-line', `“${rival.lines.intro}”`));
    const stake = el('p', 'v-stake'); stake.append(had ? `You already won the ${rival.boat.name}.` : 'Finish ahead to win the ', ...(had ? [] : [el('b', '', rival.boat.name)])); box.append(stake);
    box.append(el('small', '', touch ? 'TAP TO START' : 'SPACE, ENTER or A TO START'));
    box.setAttribute('role', 'status'); box.addEventListener('pointerdown', onSkip);
    before.before(box);
  }
  dispose() { this.el.remove(); }
}

/** Name and emblem over the boat, drawn at much the same size near and far, for every camera in turn. */
export class RivalTag {
  constructor(world, rival, boat) {
    const c = document.createElement('canvas'), W = (c.width = 512), H = (c.height = 128), x = c.getContext('2d'), name = rival.name.toUpperCase(), font = (px) => `italic 800 ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    let px = 60; x.font = font(px); while (x.measureText(name).width > 380 && px > 26) x.font = font((px -= 2));
    const w = x.measureText(name).width + 96, x0 = (W - w) / 2;
    x.fillStyle = 'rgba(4,10,26,.8)'; x.beginPath(); x.moveTo(x0 + 14, 8); x.lineTo(x0 + w + 8, 8); x.lineTo(x0 + w - 8, 88); x.lineTo(x0 - 2, 88); x.fill();
    x.fillStyle = rival.boat.colors.accent; x.fillRect(x0 - 2, 88, w - 6, 7); x.beginPath(); x.moveTo(W / 2 - 15, 98); x.lineTo(W / 2 + 15, 98); x.lineTo(W / 2, 122); x.fill();
    x.save(); x.translate(x0 + 14, 16); x.scale(1.34, 1.34); x.fill(new Path2D(pathOf(rival)), 'evenodd'); x.restore();
    x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(name, x0 + 84, 51);
    this.map = new THREE.CanvasTexture(c); this.map.colorSpace = THREE.SRGBColorSpace;
    this.s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.map, transparent: true, depthWrite: false, fog: false, toneMapped: false })); this.s.center.set(0.5, 0.04); this.s.renderOrder = 8;
    this.world = world; this.boat = boat; world.scene.add(this.s);
  }
  /** `focus`: the boat this camera follows. Its own name would only be in the way. */
  aim(cam, focus) {
    const b = this.boat, d = Math.hypot(b.x - cam.position.x, b.z - cam.position.z), on = b === focus ? 0 : smooth(9, 16, d) * (1 - smooth(230, 300, d)), k = 0.062 * Math.pow(clamp(d, 14, 300), 0.86) * (cam.fov / 60) * 1.7;
    this.s.visible = on > 0.02; this.s.material.opacity = 0.95 * on; this.s.position.set(b.x, b.y + 3.1 + d * 0.006, b.z); this.s.scale.set(k * 4, k, 1);
  }
  dispose() { this.world.scene.remove(this.s); this.map.dispose(); this.s.material.dispose(); }
}
