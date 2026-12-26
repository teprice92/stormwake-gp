// Whirlpools and wave machines: the content's profile (docs/CONTENT.md, "v0.14 whirlpools and wave machines") turned into water that moves
// and pushes. One of these belongs to a race. The water's shape lives in waves.js, where physics and shaders share it. No Three.js in here.
import { setToys, trainShape } from './waves.js';
import { clamp, num, smooth, wrapAngle } from './util.js';

const TAU = Math.PI * 2, MOST = 24;                                    // of each on one course. The shaders draw the nearest few (waves.js)
export const PULL = 60, SWIRL = 30, TWIST = 2.2, DRAG = 2.8;         // at strength 1: m/s2 inwards and round, turn of the bow in rad/s, and speed lost per second in the core
const FAIR = 0.8;                                                      // share of its strength a whirlpool has on a calm day. The worst weather brings out the rest, never more
const ROCKET = 0.35, HELM = 0.45;                                      // what is left of it under boost; what steering straight out takes off
const RIM = 2;                                                         // metres past the edge before the same whirlpool can catch the same boat again
const FELT = 0.18;                                                     // seconds in its grip before getting out is worth a word
const LANE = 42, RUSH = 40;                                            // metres a wave train reaches either way along the course, and how fast its crests run, m/s
const CARRY = 5, FACE = 9;                                              // m/s2 a train drives a hull along, per metre of its height: anywhere in it, and extra on the front of a crest
const HEAR = 240;                                                      // metres ahead at which a player is told that a machine is about to go

const gapOf = (track, a, b) => { const L = track.loop; let d = (a - b) % L; if (d > L / 2) d -= L; else if (d < -L / 2) d += L; return d; };

export class WaterToys {
  /** `profile`: { whirlpools, waveMachines }, or null for none. */
  constructor(track, profile = null) {
    this.track = track; this.events = [];
    const at = (o) => { const s = clamp(num(o.t, 0), 0, 1) * track.length, lat = clamp(num(o.offset, 0), -1, 1) * track.half, p = track.at(s, lat); return { s, lat, x: p.x, y: p.y, z: p.z, tx: p.tx, tz: p.tz, yaw: p.yaw }; };
    const list = (k) => (Array.isArray(profile?.[k]) ? profile[k] : []).slice(0, MOST);
    /** `spin`: +1 turns from +x towards +z. Chosen so that the side nearest the middle of the course flows forwards: skimming it gives a push. */
    this.pools = list('whirlpools').map((o) => {
      const p = at(o), r = clamp(num(o.radius, 10), 4, 20), strength = clamp(num(o.strength, 0.4), 0, 1);
      return { ...p, kind: 'pool', r, strength, power: strength * FAIR, depth: r * (0.1 + 0.16 * strength), spin: p.lat < 0 ? -1 : 1, tell: clamp(num(o.telegraphM, 130), 40, 250), escape: clamp(num(o.escapeSec, 1), 0.2, 2) };
    });
    /** `phase`: quiet, tell (warning) or pulse. `env`: 0 to 1, how high the waves stand now. `left`: seconds to the next phase. */
    this.machines = list('waveMachines').map((o) => {
      const p = at(o), amp = clamp(num(o.amplitude, 1.5), 0, 3), period = clamp(num(o.periodSec, 7), 3, 60), tell = clamp(num(o.telegraphSec, 2), 0.5, period), rest = clamp(num(o.escapeSec, 2.5), 0, period);
      // The middle of the course stays clear, wherever the lane lies.
      const wide = Math.abs(p.lat) > 7 ? clamp(Math.abs(p.lat) - 3, 4, 10) : Math.min(10, track.half * 0.4);
      return { ...p, kind: 'machine', amp, period, tell, pulse: Math.max(0.3, period - tell - rest), wide, long: LANE, bend: track.k[track.index(p.s)], wave: TAU / (20 + 3 * amp),
        phase: 'quiet', left: 0, env: 0, denv: 0, run: 0, on: 0 };
    });
    this.active = this.pools.length + this.machines.length > 0;
    this.publish();
  }
  /** Hand the water to waves.js. Every step does, so two races never mix. */
  publish() { setToys(this.pools, this.machines); }

  /** `clock`: seconds since GO. `rough`: 0 to 1, how bad the weather is. */
  step(dt, clock, rough = 0) {
    if (!this.active) { this.publish(); return; }
    for (const p of this.pools) p.power = p.strength * (FAIR + (1 - FAIR) * clamp(rough, 0, 1));
    for (const m of this.machines) {
      const was = m.phase, t = clock > 0 ? clock % m.period : m.period, w = (t - m.tell) / m.pulse;
      m.phase = clock <= 0 ? 'quiet' : t < m.tell ? 'tell' : w < 1 ? 'pulse' : 'quiet';
      m.left = m.phase === 'tell' ? m.tell - t : m.phase === 'pulse' ? m.pulse * (1 - w) : clock <= 0 ? -clock : m.period - t;
      // Swells up over a third of the pulse, stands, and sinks again: nothing is left of it when the quiet begins.
      const up = clamp(w * 3, 0, 1), down = clamp((1 - w) * 3, 0, 1), e = Math.min(up, down);
      m.env = m.phase === 'pulse' ? e * e * (3 - 2 * e) : 0;
      m.denv = m.phase === 'pulse' && e < 1 ? ((6 * e * (1 - e) * 3) / m.pulse) * (up < down ? 1 : -1) : 0;
      m.run = m.phase === 'pulse' ? m.wave * RUSH * (t - m.tell) : 0; m.rush = m.wave * RUSH;
      m.on = m.phase === 'tell' ? smooth(0, 1, 1 - m.left / m.tell) : m.env;
      if (m.phase !== was && m.phase !== 'quiet') this.events.push({ type: m.phase, toy: m });
    }
    this.publish();
  }

  /** What the water does to one hull in one step: changes its velocity and heading. */
  push(b, dt) {
    const wet = b.contact; let hold = null;
    for (const p of this.pools) {
      const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz);
      const g = b.whirl?.pool === p ? b.whirl : null;
      if (d >= p.r + (g ? RIM : 0)) continue;
      hold = g || { pool: p, t: 0, free: false, felt: 0 };
      if (d >= p.r || wet < 0.05 || hold.free) continue;
      const q = d / p.r, nx = d > 0.05 ? dx / d : 0, nz = d > 0.05 ? dz / d : 0;
      hold.t += dt;
      if (hold.t >= p.escape) { hold.free = true; b.events.push({ type: 'whirlFree' }); continue; }        // it lets go, whatever the driver did
      // Helm: steering towards the way out loosens its grip, whichever side that is.
      const rx = -Math.cos(b.yaw), rz = Math.sin(b.yaw), out = clamp((nx * rx + nz * rz) * b.steer * 1.4, 0, 1);
      const k = p.power * Math.min(1, wet * 1.5) * (b.boosting ? ROCKET : 1) * (1 - HELM * out) / Math.sqrt(b.mass / 1.1), bite = 2.6 * q * (1 - q * q);
      b.vx += (-nx * PULL - nz * p.spin * SWIRL) * bite * k * dt; b.vz += (-nz * PULL + nx * p.spin * SWIRL) * bite * k * dt;
      b.yaw = wrapAngle(b.yaw - p.spin * TWIST * bite * k * dt);
      const slow = Math.exp(-DRAG * k * (1 - q) * dt); b.vx *= slow; b.vz *= slow;
      if (bite > 0.35) { hold.felt += dt; if (hold.felt >= FELT && !hold.told) { hold.told = true; b.events.push({ type: 'whirl' }); } }
    }
    if (b.whirl && !hold && b.whirl.told && !b.whirl.free) b.events.push({ type: 'whirlOut' });
    b.whirl = hold;

    let face = 0;
    if (b.clear < 2) for (const m of this.machines) {           // skipping from crest to crest counts as riding, sailing over the lot doesn't
      if (!(m.env > 0.02)) continue;
      trainShape(m, b.x, b.z, W); const along = Math.sin(b.yaw) * m.tx + Math.cos(b.yaw) * m.tz; if (W.cover < 0.02 || along < 0.5) continue;
      face = m.amp * m.env * W.cover * (CARRY + FACE * W.front);
      b.vx += m.tx * face * dt; b.vz += m.tz * face * dt;
    }
    b.surf = face > 3 ? b.surf + dt : Math.max(0, b.surf - dt * 1.5);
    if (b.surf > 0.22 && !b.surfing) { b.surfing = true; b.events.push({ type: 'surf' }); } else if (b.surf <= 0) b.surfing = false;
  }

  /** Will machine m be sending waves `sec` from now? For whoever wants to be there when it does. */
  willRun(m, sec, clock) { const t = (Math.max(0, clock) + sec) % m.period; return t > m.tell + m.pulse * 0.15 && t < m.tell + m.pulse * 0.8; }

  /** The next thing a boat at arc length s should know about, or null: { toy, d }, d in metres to where it begins. */
  ahead(s) {
    let best = null;
    for (const p of this.pools) { const d = gapOf(this.track, p.s, s) - p.r; if (d > -2 * p.r && d <= p.tell && (!best || d < best.d)) best = { toy: p, d }; }
    for (const m of this.machines) { const d = gapOf(this.track, m.s, s) - m.long; if (m.phase !== 'quiet' && d > -2 * m.long && d < HEAR && (!best || d < best.d)) best = { toy: m, d }; }
    return best;
  }

  /** For traffic: places it has to go round, as chaos.js wants them. */
  get blocks() { return [...this.pools.map((p) => ({ s: p.s, lat: p.lat, r: p.r * 0.8, l: p.r })), ...this.machines.map((m) => ({ s: m.s, lat: m.lat, r: m.wide * 0.7, l: m.long }))]; }
  /** The whirlpool at a spot, `room` metres of margin included. */
  poolAt(x, z, room = 0) { return this.pools.find((p) => Math.hypot(p.x - x, p.z - z) < p.r + room) || null; }
}

const W = {};

/** What the menus call the hazards of a profile. Anything that isn't one, such as the `false` of a time trial, has none. */
export const toyNames = (toys) => [toys?.whirlpools?.length && 'WHIRLPOOL', toys?.waveMachines?.length && 'WAVE MACHINE'].filter(Boolean);
