// Sprints: races from one place to another. The course is an open Track (track.js); this keeps each boat's chain of checkpoints, which has
// to be taken in order, says how far it is to the finish, and decides when a boat is sent back and where to. No Three.js in here.
import { clamp } from './util.js';

const ROOM = 6;                       // metres past the edge of the water that still count: sliding wide in a storm is no missed checkpoint, driving round one is
const BACK = 4;                       // seconds to turn round for a missed checkpoint before the boat is put back
const LOST = 5;                       // seconds of driving the wrong way before the same happens
const LANES = [-0.3, 0.3, -0.1, 0.1]; // where boats are put back, by entry, so two never land on each other

/** Is this course raced once, from its start to its finish? */
export const isSprint = (def) => def?.type === 'sprint';

/** Every boat's way along one sprint, as `Race.sprint`; per boat in `entry.leg`:
 *  `next`     index of the checkpoint it needs now. The last one is the finish
 *  `missed`   it is past that one without having gone through
 *  `left`     seconds until it is put back, or null while all is well */
export class Sprint {
  constructor(track, entries) {
    this.track = track; this.gates = track.gates;
    for (const e of entries) e.leg = { next: 0, missed: false, left: null };
  }
  /** Checkpoints on the way, without the finish. */
  get count() { return this.gates.length - 1; }
  /** On the way to the finish, with every checkpoint done. */
  closing(e) { return e.leg.next >= this.count; }
  /** Metres to the finish line, along the course. */
  left(e) { return e.finishTime !== null ? 0 : clamp(this.track.length - e.boat.loc.s, 0, this.track.length); }

  /** After the boat has moved. Calls `pass(index, s)` for every checkpoint taken and returns true if it has to be put back now. */
  step(e, dt, pass) {
    const b = e.boat, leg = e.leg, s = b.loc.s;
    while (e.finishTime === null && s >= this.gates[leg.next] && !leg.missed) {
      const at = this.gates[leg.next];
      if (Math.abs(b.loc.lat) > this.track.bank(at, Math.sign(b.loc.lat) || 1) + ROOM) { leg.missed = true; leg.left = BACK; b.events.push({ type: 'cpMiss', cp: leg.next + 1 }); break; }
      pass(leg.next++, at);
    }
    // Back behind it: another try.
    if (leg.missed && s < this.gates[leg.next]) leg.missed = false;
    // Whoever cut one is not ahead of those who still have it to come.
    e.progress = leg.missed ? this.gates[leg.next] : s;
    if (e.finishTime !== null) { leg.left = null; return false; }
    if (leg.missed) leg.left -= dt; else leg.left = e.wrongWay > 1 ? LOST - e.wrongWay : null;
    return leg.left !== null && leg.left <= 0;
  }

  /** Where a boat goes back to: just past the last checkpoint it took, or the start line. */
  home(e) { return e.leg.next ? this.gates[e.leg.next - 1] + 3 : -8; }
  lane(e) { return LANES[e.id % LANES.length] * this.track.half; }
}
