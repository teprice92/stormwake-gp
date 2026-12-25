// Weather during a race: turns the content's sample (docs/CONTENT.md, "v0.13 dynamic weather") into a sea, a wind and lightning.
// No Three.js in here. One of these belongs to a race and everybody in it meets the same weather at the same moment.
import { setSea } from './waves.js';
import { clamp, rng, smooth } from './util.js';

const WIND = 7.2;                                // m/s2: sideways push on a boat of average weight in the hardest gust there can be
const STEADY = 0.35;                             // share of that which blows all the time. The rest comes in gusts
const VEER = 0.3;                                // radians: how far the wind swings to either side of where it blows from
export const GUST = { tell: 1.4, rise: 0.8, hold: 1.1, fall: 1.2, gap: [2.6, 4.6] };       // seconds. `tell`: the warning before anything is felt
const GUSTY = 0.12;                              // below this much gustiness there are none
const FLASH = 0.55, FLASH_GAP = 2.5;             // seconds a flash takes to die away, and the least between two: far from anything that flickers
const FIELDS = ['waveAmpMult', 'windStrength', 'gustiness', 'rainIntensity', 'fogDensity', 'lightningHz'];
export const CALM = Object.freeze({ phase: 'calm', nextPhase: null, remainingSec: null, warning: false, waveAmpMult: 1, windStrength: 0, gustiness: 0, rainIntensity: 0, fogDensity: 0, lightningHz: 0 });

/** How each phase is announced, and its colour on the HUD. */
export const PHASES = {
  calm: { name: 'CALM', tone: '#9be8ff' }, chop: { name: 'CHOP', tone: '#7fd0ff' }, squall: { name: 'SQUALL', tone: '#ffc24a' },
  storm: { name: 'STORM', tone: '#ff7a5a' }, clearing: { name: 'CLEARING', tone: '#b6ffd0' },
};
export const phaseName = (id) => PHASES[id]?.name || String(id).toUpperCase();

export class Weather {
  /** `at(seconds since GO)`: the content's sample. Null for a race without weather: a flat calm, exactly as before there was any. */
  constructor(at = null, seed = 1) {
    this.at = at; this.random = rng(seed ^ 0x5ea57);       // its own stream, so that weather never changes who races or how they drive
    this.from = this.random() * Math.PI * 2;               // the wind blows towards this heading, more or less
    this.now = CALM; this.events = [];
    /** Push on an average boat, m/s2, world axes. `level`: 0 to 1 of the most there can be. */
    this.wind = { x: 0, z: 0, yaw: this.from, level: 0 };
    /** `t`: seconds into the gust, warning included. `power`: 0 to 1, what is felt of it now. */
    this.gust = { on: false, coming: false, t: 0, power: 0, wait: 1.5 };
    /** Lightning: how bright right now, 0 to 1, and which way it struck. */
    this.flash = 0; this.bolt = { yaw: 0, seed: 0 };
    this.charge = 0; this.strike = 0.35 + 0.3 * this.random(); this.sinceFlash = 99;
    this.step(0, 0);
  }

  /** 0 on a calm sea to 1 in the worst of it: how much care it takes. For the AI and the looks. */
  get rough() { return this.now.windStrength; }

  step(dt, clock) {
    const was = this.now, s = this.at && clock > 0 ? this.at(clock) : null;
    // A bad sample must not reach the physics: one NaN there and every boat is gone.
    const now = (this.now = s && FIELDS.every((k) => Number.isFinite(s[k])) ? s : CALM);
    setSea(clamp(now.waveAmpMult, 0.2, 2));
    if (now === CALM && was === CALM) return;

    if (now.warning && now.nextPhase && !(was.warning && was.nextPhase === now.nextPhase)) this.events.push({ type: 'warn', phase: now.nextPhase, sec: now.remainingSec });
    if (now.phase !== was.phase) this.events.push({ type: 'phase', phase: now.phase });

    const g = this.gust, gusty = clamp(now.gustiness, 0, 1);
    if (!g.on) { g.wait -= dt; if (g.wait <= 0 && gusty > GUSTY) { g.on = true; g.t = 0; this.events.push({ type: 'gust' }); } }
    else if ((g.t += dt) > GUST.tell + GUST.rise + GUST.hold + GUST.fall) { g.on = false; g.wait = GUST.gap[0] + (GUST.gap[1] - GUST.gap[0]) * this.random(); }
    const t = g.on ? g.t - GUST.tell : -1;
    g.coming = g.on && t < 0;
    g.power = t < 0 ? 0 : smooth(0, GUST.rise, t) * (1 - smooth(GUST.rise + GUST.hold, GUST.rise + GUST.hold + GUST.fall, t));

    const w = this.wind; w.yaw = this.from + VEER * Math.sin(clock * 0.11) + 0.4 * VEER * Math.sin(clock * 0.37 + 1);
    w.level = clamp(now.windStrength, 0, 1) * (STEADY + (1 - STEADY) * gusty * g.power);
    w.x = Math.sin(w.yaw) * w.level * WIND; w.z = Math.cos(w.yaw) * w.level * WIND;

    // The content gives a rate. It is saved up rather than rolled for, so a storm always gets its share and never a volley.
    this.sinceFlash += dt; this.charge += clamp(now.lightningHz, 0, 1) * dt;
    if (this.charge >= this.strike && this.sinceFlash > FLASH_GAP && now.lightningHz > 0) {
      this.charge -= this.strike; this.strike = 0.6 + 0.8 * this.random(); this.sinceFlash = 0;
      this.bolt = { yaw: this.random() * Math.PI * 2, seed: this.random() };
      this.events.push({ type: 'flash', far: 0.3 + 0.7 * this.random() });
    }
    this.flash = this.sinceFlash < FLASH ? (1 - this.sinceFlash / FLASH) ** 2 : 0;
  }
}
