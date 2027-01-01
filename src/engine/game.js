import * as THREE from 'three';
import { Track } from './track.js';
import { COUNTDOWN, Race } from './race.js';
import { World } from './world.js';
import { BoatView } from './boatView.js';
import { PickupView } from './pickupView.js';
import { RingView } from './ringView.js';
import { WaterToysView } from './waterToysView.js';
import { SprintView } from './sprintView.js';
import { GhostView } from './ghostView.js';
import { Ghost, Trials, courseId } from './trial.js';
import { DramaView } from './dramaView.js';
import { ChaosView } from './chaosView.js';
import { CrashView } from './crashView.js';
import { saveCrashes, savedCrashes } from './crash.js';
import { Finds } from './finds.js';
import { Unlocks, painted } from './unlocks.js';
import { Rivals } from './rivals.js';
import { RivalIntro, RivalTag } from './rivalView.js';
import { saveLevel, savedLevel } from './difficulty.js';
import { ChaseCamera, layout, columns, orbit } from './view.js';
import { Hud } from './hud.js';
import { Menu } from './menu.js';
import { Input } from './input.js';
import { Touch } from './touch.js';
import { Audio } from './audio.js';
import { setToys, waveSample } from './waves.js';
import { damp, clamp, wrapAngle } from './util.js';
import { loadModels } from './models.js';
import { Post, TIERS, TIER_ORDER } from './post.js';
import { CustomTracks, copyOf, readStore, writeStore } from './customTracks.js';
import { Editor } from './editor.js';
import { Fullscreen } from './fullscreen.js';
import { install } from './pwa.js';

const STEP = 1 / 120;
const BIG_AIR = 0.9;        // seconds. Waves give under 0.8, ramps 1.5 to 2, so this is called in mid-flight
const BIG_HOP = 1.6;        // a boost jump alone stays under 1.5, and is too common to shout about
const WRONG_WAY = 2;        // seconds before the announcer steps in; the HUD warns sooner
const INTRO = 4.5;          // seconds a rival's card stays up before the countdown
export const QUALITY = ['auto', ...TIER_ORDER];

/** Owns the renderer, the current screen and the current race. */
export class Game {
  constructor(app, content) {
    this.app = app; this.content = content;
    this.players = 2; this.trackIndex = 0; this.rulesIndex = 0; this.split = 'rows';
    this.boatIndex = [0, 1, 2, 3].map((i) => i % content.boats.length);
    this.ready = [false, false, false, false];
    this.seed = Math.floor(Math.random() * 1e6);
    this.state = 'boot'; this.time = 0;

    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.setScissorTest(true); r.autoClear = true;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.post = new Post(r);
    loadModels({ off: new URLSearchParams(location.search).get('models') === 'code' });      // slots for generated models: boats pick theirs up when they are next built
    const saved = readStore('stormwake.quality');
    this.quality = QUALITY.includes(saved) ? saved : 'auto'; this.autoTier = 0;
    this.difficulty = savedLevel(); this.crashes = savedCrashes();
    this.custom = new CustomTracks(content.validateTrack); this.finds = new Finds(); this.unlocks = new Unlocks(content, this.finds); this.rivals = new Rivals(content);
    this.trial = false; this.trials = content.trial && new Trials(content);      // `trial`: racing the clock, not a fleet
    app.querySelector('#stage').append(r.domElement);
    this.hudRoot = app.querySelector('#huds');
    this.audio = new Audio(); this.audio.setContent(content.sound); this._dropSounds();
    this.menu = new Menu(app.querySelector('#menu'), this);
    this.fullscreen = new Fullscreen(app, (on, asked) => this._fullscreenChanged(on, asked));
    this.install = install; install.onChange = () => this.menu.installChanged();
    this.input = new Input((a, src, rep) => this.onNav(a, src, rep));
    this.touch = this.input.touch = new Touch(app.querySelector('#touch'), app.querySelector('#rotate'), this);
    this.editor = new Editor(app.querySelector('#editor'), this);
    this.menuCam = new THREE.PerspectiveCamera(45, 1, 0.3, 4000);
    this.views = []; this.showViews = []; this.huds = []; this.boatViews = []; this.cams = [];
    this.pixelScale = 1; this.slow = 0;
    this._size();
    // Resizing clears the canvas, so only note it here and let the next frame do it just before drawing.
    const resized = () => { this.resized = true; };
    addEventListener('resize', resized); new ResizeObserver(resized).observe(app);
    addEventListener('gamepadconnected', () => this._padsChanged()); addEventListener('gamepaddisconnected', () => this._padsChanged());
  }

  start() {
    this.toTitle();
    let last = performance.now();
    this.renderer.setAnimationLoop((now) => {
      const raw = (now - last) / 1000; last = now;
      this.input.pollMenus(now);
      this.frame(clamp(raw, 0, 0.05));
      this._adapt(raw);
    });
  }

  // ---- content ----
  trackList() {
    const list = [...this.content.tracks.map((def) => ({ def })), ...this.content.sprints.map((def) => ({ def, sprint: true })), ...this.custom.list.map((def) => ({ def, custom: true }))];
    if (this.content.randomTrack) list.push({ def: this._random(), random: true });
    return list;
  }
  _random() {
    if (this.randomSeed !== this.seed) { this.randomDef = this.content.randomTrack(this.seed); this.randomSeed = this.seed; }
    return this.randomDef;
  }
  get trackDef() {
    if (this.draft) return this.draft;           // racing straight from the editor
    const list = this.trackList();
    this.trackIndex = clamp(this.trackIndex, 0, list.length - 1);
    return list[this.trackIndex].def;
  }
  /** Shipped tracks have their own music. Generated and editor tracks share the default. */
  get musicId() { const { id } = this.trackDef; return [...this.content.tracks, ...this.content.sprints].some((t) => t.id === id) ? id : null; }
  /** Generated courses and unsaved drafts come and go, so what is found on them isn't kept. */
  get _keeps() { const { def } = this.race.track; return this.content.tracks.includes(def) || this.content.sprints.includes(def) || (!this.draft && this.custom.list.includes(def)); }
  /** Who comes through on this track, and when. Undefined leaves it to the race. */
  get _passes() { return this.content.chaosFor?.(this.trackDef) ?? undefined; }
  /** Whirlpools and wave machines: (track def, mode) => profile, or null for none. */
  get _toys() { return this.content.toys; }
  /** The boats on offer: everybody's, then the rivals', locked or not. Stock ones only against the clock. */
  get fleet() { return this.rivals.choice(this.trial); }
  /** The boss waiting on the chosen track under the chosen rules, or null. */
  get rival() { return this.rivals.at(this.trackDef, this.rules, this.content.tracks); }
  get rules() { return this.trial ? this.content.trial.rules : this.content.rules[this.rulesIndex]; }
  /** The id a track's times are kept under. */
  courseOf(def) { return courseId(def, this.custom.list.includes(def)); }

  // ---- screens ----
  toEditor(def = null) {
    clearTimeout(this.swap); clearTimeout(this.go);
    this.state = 'editor'; this.audio.editorScene();
    this._clearRace(); this.draft = null; this.menu.hide(); this.input.muted = true;
    this.editor.open(def);
  }
  /** Saved tracks are edited in place; shipped and random ones open as a copy. */
  editSelected() {
    const t = this.trackList()[this.trackIndex]; if (t.sprint) { this.audio.play('ringMiss'); return; }      // the editor only draws loops
    this.toEditor(t.custom ? t.def : copyOf(t.def, t.random ? t.def.name : `${t.def.name} Remix`));
  }
  leaveEditor() {
    const i = this.custom.find(this.editor.def); if (i >= 0) this.trackIndex = this.content.tracks.length + this.content.sprints.length + i;
    this.editor.close(); this.input.muted = false; this.input.down.clear(); this.toTracks();
  }
  raceDraft(def) {
    this.editor.close(); this.input.muted = false; this.input.down.clear();
    this.trial = false; this.draft = def; this.startRace();
  }

  toTitle() { this.draft = null; this.state = 'title'; this.audio.menuScene(); this._attract(); this.menu.title(); }
  /** Time trial: always one player, one lap, nobody else out there. */
  chooseTrial() { if (!this.trials) return; this.choosePlayers(1, true); }
  choosePlayers(n, trial = false) { this.players = n; this.trial = trial; this.boatIndex = this.boatIndex.map((i) => (i < this.fleet.length ? i : 0)); this.toTracks(); this.audio.title(); }
  toTracks() { this.draft = null; this.state = 'tracks'; this.audio.menuScene(); this._attract(); this.menu.tracks(); }
  pickTrack(i) {
    if (i === this.trackIndex) return;
    this.trackIndex = i;
    // Rebuilding the backdrop is heavy-ish; wait until the cursor settles.
    clearTimeout(this.swap);
    this.swap = setTimeout(() => { if (this.state === 'tracks') this._attract(); }, 220);
  }
  /** The other tab of track select, on the course last chosen there. */
  showTracks(sprints) {
    const list = this.trackList(), was = this.trackIndex, first = list.findIndex((t) => !!t.sprint === sprints); if (first < 0) return;
    const back = this.lastOf?.[sprints] ?? first; (this.lastOf ||= {})[!sprints] = was;
    this.pickTrack(!!list[back]?.sprint === sprints ? back : first); this.menu.tracks('tab');
  }
  /** Do hard hits blow boats up? Counts from the next race on, and in the one that is running. */
  toggleCrashes() { this.crashes = !this.crashes; saveCrashes(this.crashes); if (this.race && !this.race.trial) this.race.crashes.on = this.crashes; this.audio.play('move'); this.menu.crashesChanged(); }
  setDifficulty(id) { this.difficulty = id; saveLevel(id); }
  /** `button`: asked for by its button, which keeps the cursor. */
  reroll(button = false) {
    if (!this.content.randomTrack) return;
    this.seed = Math.floor(Math.random() * 1e6);
    this.trackIndex = this.trackList().length - 1;   // the random course is always last
    this._attract(); this.menu.tracks(button ? 'REROLL RANDOM' : null); this.audio.play('ok');
  }
  toBoats() {
    clearTimeout(this.swap);
    this.state = 'boats'; this.ready.fill(false);
    this.audio.menuScene(); this.audio.prepareRace(this.musicId, this.trackDef.id, this.trial ? null : this.rival);
    this._clearRace(); this._world(); this._lineUp(this.players);
    for (let p = 0; p < this.players; p++) this._showBoat(p);
    this.menu.boats();
  }
  /** Boats to look at, on calm-ish open water, far enough apart to stay out of each other's shot. */
  _lineUp(n) {
    this.show = Array.from({ length: n }, (_, p) => {
      const s = this.world.track.at(60 + p * 90, 0);
      return { x: s.x, z: s.z, yaw: s.yaw, y: 0, pitch: 0, roll: 0, speed: 0, steer: 0, contact: 1, airTime: 0, vx: 0, vz: 0, boost: 0, boosting: false };
    });
    this.showViews = [];
    this.cams = this.show.map(() => new THREE.PerspectiveCamera(40, 1, 0.3, 4000));
  }
  _showBoat(p, def = this.unlocks.look(this.fleet[this.boatIndex[p]])) {
    this.showViews[p]?.dispose();
    // The same boat in another colour goes through its transformation again, but quietly.
    this.show[p].seen = this.show[p].def?.id === def.id ? 6.5 : 0; this.show[p].def = def;
    this.showViews[p] = new BoatView(this.world, this.show[p]);
    if (!this.rivals.open(def)) this.showViews[p].model.silhouette();
  }
  boatNav(p, a) {
    if (this.state !== 'boats' || p >= this.players) return;
    const n = this.fleet.length;
    if ((a === 'left' || a === 'right') && !this.ready[p]) {
      this.boatIndex[p] = (this.boatIndex[p] + (a === 'left' ? n - 1 : 1)) % n;
      this._showBoat(p); this.audio.play('move');
    } else if (a === 'ok' && !this.rivals.open(this.fleet[this.boatIndex[p]])) { this.audio.play('ringMiss'); this.menu.locked(p); return;
    } else if (a === 'ok') { this.ready[p] = !this.ready[p]; this.audio.play('ok'); }
    else return;
    this.menu.boatPanel(p);
    if (this.ready.slice(0, this.players).every(Boolean)) {
      clearTimeout(this.go); this.go = setTimeout(() => { if (this.state === 'boats' && this.ready.slice(0, this.players).every(Boolean)) this.startRace(); }, 350);
    }
  }

  // ---- paint shop ----
  /** `p`: the player who asked, from boat select. Left out on the title screen. */
  toGarage(p = -1) {
    if (!this.unlocks.any || (this.state !== 'title' && this.state !== 'boats')) return;
    if (p >= 0 && this.rivals.owner(this.fleet[this.boatIndex[p]])) { this.audio.play('ringMiss'); return; }     // a rival's livery is its own
    clearTimeout(this.go);
    this.garage = { p, boat: p < 0 ? 0 : this.boatIndex[p], skin: null };
    this.state = 'garage'; this._clearRace(); this._world(); this._lineUp(1);
    this.garageBoat(0);
  }
  get garageDef() { return this.content.boats[this.garage.boat]; }
  /** Step through the boats. Each opens on the paint it wears. */
  garageBoat(step) {
    const n = this.content.boats.length, g = this.garage;
    g.boat = (g.boat + step + n) % n; g.skin = this.unlocks.wearing(this.garageDef);
    this._showBoat(0, painted(this.garageDef, g.skin)); this.menu.garage(step ? 'boat' : 'skins');
  }
  /** Look at a paint, owned or not. Only `garageUse` puts it on. */
  garagePreview(skin) {
    if (skin === this.garage.skin) return;
    this.garage.skin = skin; this._showBoat(0, painted(this.garageDef, skin));
  }
  /** Wear the paint on show if it is owned. If not, ask before spending anything. */
  garageUse() {
    const { skin } = this.garage, def = this.garageDef;
    if (this.unlocks.equip(def, skin)) this.menu.garage('skins');
    else if (skin.cost <= this.unlocks.balance) this.menu.askUnlock(def, skin);
    else { this.audio.play('ringMiss'); this.menu.tooDear(); }
  }
  garageBuy() {
    const { skin } = this.garage, def = this.garageDef;
    if (this.unlocks.buy(def, skin)) { this.unlocks.equip(def, skin); this.audio.play('eye'); }
    this.menu.garage('skins');
  }
  /** Back where the player came from. Boat select then shows the boat they were last looking at. */
  leaveGarage() {
    const { p, boat } = this.garage;
    if (p < 0) this.toTitle(); else { this.boatIndex[p] = boat; this.toBoats(); }
  }

  _padsChanged() { if (this.state === 'boats') for (let p = 0; p < this.players; p++) this.menu.boatPanel(p); }

  onNav(a, src, repeat) {
    const s = this.state;
    if (src.pad !== undefined) this.audio.unlock();         // where the browser lets a pad press start sound
    if (s === 'editor') { if (a === 'back') this.leaveEditor(); return; }   // gamepad only; the editor has its own keys
    if (a === 'fullscreen') { this.toggleFullscreen(); return; }
    if (a === 'graphics') { this.cycleQuality(); return; }
    if (a === 'mute') { this.toggleMute(); return; }
    if (a === 'blur') { if (s === 'race' && !document.hasFocus()) this.pause(); return; }
    if (s === 'race') {
      if (a === 'ok' && this.intro && !repeat) this.skipIntro();
      else if (a === 'esc' || a === 'pause') this.pause();
      else if (a === 'split') this.toggleSplit();
      return;
    }
    if (a === 'esc') a = 'back';
    if (a === 'back' && this.menu.leave) { this.audio.play('back'); this.menu.unsound(); return; }
    if (s === 'pause') { if (a === 'back' || a === 'pause') this.resume(); else this.menu.nav(a); return; }
    if (s === 'boats') {
      const p = src.pad !== undefined ? this.input.padPlayer(src.pad, this.players) : this.players === 1 ? 0 : src.kb;
      if (a === 'alt') { if (p < this.players) this.toGarage(Math.max(0, p)); return; }
      if (a === 'back') { if (p >= 0 && this.ready[p]) this.boatNav(p, 'ok'); else { this.audio.play('back'); this.toTracks(); } } else if (p >= 0) this.boatNav(p, a);
      return;
    }
    if (a === 'back') {
      this.audio.play('back');
      if (s === 'garage') { if (!this.menu.unask()) this.leaveGarage(); } else if (s === 'tracks') this.toTitle(); else if (s === 'results') { if (this.draft) this.toEditor(); else this.toTracks(); }
      return;
    }
    if (a === 'alt' && s === 'tracks') return this.reroll();
    // Don't let a boost key still held at the flag skip the results.
    if (s === 'results' && a === 'ok' && (repeat || this.time - this.resultsAt < 0.8)) return;
    this.menu.nav(a);
  }

  // ---- race lifecycle ----
  _world() {
    const def = this.trackDef;
    if (this.world?.track.def === def) return this.world;
    this.world?.dispose();
    this.world = new World(this.renderer, new Track(def), this.content.scenery?.(def) || null);
    this.shadowKey = null;
    return this.world;
  }
  _clearRace() {
    for (const v of [...this.boatViews, ...this.showViews]) v.dispose();
    for (const h of this.huds) h.dispose();
    this.pickupView?.dispose(); this.crashView?.dispose(); this.crashView = null; this.dramaView?.dispose(); this.chaosView?.dispose(); this.ringView?.dispose(); this.ghostView?.dispose(); this.toysView?.dispose(); this.sprintView?.dispose(); setToys(); this.sprintView = this.toysView = this.ghostView = null; this.pickupView = this.dramaView = this.chaosView = this.ringView = null;
    this._endIntro(); this.rivalTag?.dispose(); this.rivalTag = null;
    this.boatViews = []; this.showViews = []; this.huds = []; this.cams = []; this.race = null;
  }
  _setRace(race) {
    this.race = race;
    this.boatViews = race.entries.map((e) => new BoatView(this.world, e.boat));
    this.crashView = new CrashView(this.world, race, this.boatViews);
    this.pickupView = new PickupView(this.world, race.pickups); this.pickupView.update(race.time);
    this.ringView = race.rings && new RingView(this.world, race.rings);
    this.sprintView = race.sprint && new SprintView(this.world, race);
    this.dramaView = new DramaView(this.world, race.drama); this.dramaView.update(race.time, 0);
    this.chaosView = new ChaosView(this.world, race.chaos); race.chaos.events.length = 0;
    this.toysView = new WaterToysView(this.world, race.toys); this.toysView.update(0, race.time); race.toys.events.length = 0;
    // Spray from the previous race would otherwise be reborn as the clock restarts.
    const d = this.world.particles.dat; d.array.fill(-1000); d.clearUpdateRanges(); d.needsUpdate = true;
  }
  /** `again`: a sprint is over once somebody is home, so the race behind the menus starts anew, further along so nobody waits for the grid. */
  _attract(again = false) {
    if (!again && this.race?.attract && this.world.track.def === this.trackDef) return;
    this._clearRace(); this._world();
    const race = new Race({ track: this.world.track, rules: { ...this.content.rules[0], aiCount: 6 }, humans: [], pool: this.content.boats, seed: 7, laps: 999, countdown: 0, chaos: this._passes, toys: this._toys });
    race.attract = true;
    for (let i = 0; i < (again ? 600 : 1800); i++) race.step(STEP, []);
    race.boats.forEach((b) => { b.events.length = 0; });
    this._setRace(race); this.focus = null;
  }
  /** `again`: straight to the countdown, without the rival's card. */
  startRace(again = false) {
    this._clearRace(); this._world(); this.menu.hide();
    const { boats } = this.content, { fleet, rival } = this;
    const picks = Array.from({ length: this.players }, (_, p) => { const b = fleet[this.boatIndex[p]]; return b && this.rivals.open(b) ? b : fleet[(this.boatIndex[p] = p % boats.length)]; });
    const humans = picks.map((b) => this.unlocks.look(b)), pool = boats.filter((b) => !picks.includes(b));     // rivals stay in stock colours
    this._setRace(new Race({ track: this.world.track, rules: this.rules, difficulty: this.difficulty, humans, pool: pool.length ? pool : boats, found: this.finds.of(this.trackDef), chaos: this._passes, weather: this.content.weather, toys: this._toys, crashes: this.crashes, rival, countdown: COUNTDOWN + (rival && !again ? INTRO : 0), seed: Math.floor(Math.random() * 1e9) }));
    if (this.race.trial) this._setTrial(this.race.trial);
    this.cams = humans.map(() => new ChaseCamera());
    this.huds = this.race.humans.map((e) => new Hud(this.hudRoot, e, this.race, humans.length === 1));
    this._layout();
    this.count = ''; this.doneAt = null; this.slow = 0; this.lastLapCalled = this.finishCalled = this.armed = false;
    this.state = 'race'; this.audio.raceScene(this.musicId, this.trackDef.id, this.race.rival && rival); this.duelDone = false;
    if (!this.race.rival) return;
    this.rivalTag = new RivalTag(this.world, rival, this.race.rival.boat);
    if (again) return;
    this.intro = new RivalIntro(this.app.querySelector('#menu'), rival, this.trackDef, { had: this.rivals.has(rival), touch: this.touch.offered, onSkip: () => { if (this.state === 'race') this.skipIntro(); } });
    this.hudRoot.classList.add('cut'); this.audio.rivalCard(rival);
  }
  /** The race clock does the timing, so pausing pauses the card too. */
  skipIntro() { if (this.intro) { this.race.clock = Math.max(this.race.clock, -COUNTDOWN); this._endIntro(); } }
  _endIntro() { this.intro?.dispose(); this.intro = null; this.hudRoot?.classList.remove('cut'); }
  /** A player is home ahead of the rival: its boat is theirs, saved there and then. */
  _duel(race) {
    if (!race.beaten || this.duelDone) return; this.duelDone = true;
    const { rival } = race.rival, e = race.entries[race.beaten.id];
    race.beaten.fresh = this.rivals.beat(rival, { trackId: rival.trackId, difficulty: race.level.id, timeSec: e.finishTime });
    this.audio.rivalDown();
  }
  /** What there is to beat on this course, and the best run so far as a ghost. */
  _setTrial(t) {
    const { boats } = this.content;
    t.course = this.courseOf(this.trackDef); t.best = this.trials.best(t.course); t.targets = this.trials.targets(t.course);
    const run = this.trials.ghost(t.course); if (!run) return;
    t.ghost = new Ghost(run, this.world.track);
    this.ghostView = new GhostView(this.world, t.ghost, boats.find((b) => b.id === run.boatId));
  }
  toggleSplit() { this.split = this.split === 'rows' ? 'columns' : 'rows'; this._layout(); }
  _layout() {
    this.rects = layout(this.players, this.split);
    this.huds.forEach((h, i) => h.place(this.rects[i]));
    this.touch.place(this.rects[0], this.w, this.h);
  }
  pause() { if (this.state !== 'race') return; this.state = 'pause'; this.audio.pause(true); this.audio.play('back'); this.menu.pause(); }
  resume() { if (this.state !== 'pause') return; this.state = 'race'; this.audio.pause(false); this.input.down.clear(); this.menu.hide(); }

  /** Drop a recording named after its slot on the window to hear it in the game, until the next reload (docs/AUDIO-ASSETS.md). */
  _dropSounds() {
    const files = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    addEventListener('dragover', (e) => { if (files(e)) e.preventDefault(); });
    addEventListener('drop', (e) => {
      if (!files(e)) return; e.preventDefault();
      for (const f of e.dataTransfer.files) this.audio.dropped(f).then((slot) => { console.info(`[stormwake] ${slot ? `${f.name} is playing as ${slot}` : `${f.name} is not named after a sound`}`); this.huds.forEach((h) => h.pop(slot ? `SOUND IN: ${slot}` : 'NOT A SOUND NAME')); }, (x) => console.warn(`[stormwake] ${f.name}: ${x.message}`));
    });
  }

  toggleMute() {
    const off = this.audio.toggle();
    this.menu.soundChanged(); this.huds.forEach((h) => h.pop(off ? 'SOUND OFF' : 'SOUND ON'));
  }

  // ---- fullscreen ----
  async toggleFullscreen() {
    if (!this.fullscreen.supported || await this.fullscreen.toggle()) return;
    this.menu.fullscreenChanged(true); this.huds.forEach((h) => h.pop('PRESS F FOR FULLSCREEN'));
  }
  _fullscreenChanged(on, asked) {
    this.resized = true; this.menu.fullscreenChanged();
    if (on) this.touch.lockLandscape();
    // The browser keeps the Esc that leaves fullscreen to itself. Whoever pressed it mid-race wanted to stop.
    if (!on && !asked) this.pause();
  }

  // ---- frame ----
  frame(dt) {
    this.time += dt;
    if (this.resized) this._size();
    this.touch.update();                           // may pause
    const s = this.state;
    if (s === 'editor') return;                    // it covers the whole window
    if (s === 'boats' || s === 'garage') this._boatsFrame(dt);
    else if (this.race) {
      if (s !== 'pause') this._simulate(dt);
      if (s === 'title' || s === 'tracks') this._attractView(dt);
      else this._raceView(s === 'pause' ? 0 : dt);
    }
    this._render();
  }

  _simulate(dt) {
    const race = this.race, n = Math.max(1, Math.ceil(dt / STEP - 1e-6)), h = dt / n;
    this.inputs = race.humans.map((e) => this.input.read(e.player, this.players));
    race.chaos.cap = this.players > 2 || this.tier === 'low' ? 1 : 2;         // each one costs a wake, spray and shadows in every viewport
    if (dt > 0) for (let i = 0; i < n; i++) race.step(h, this.inputs);
    if (this.intro && race.clock >= -COUNTDOWN) this._endIntro();
    if (this.state === 'race') this._duel(race);
    if (race.attract && race.sprint && race.finished) { this._attract(true); return; }
    this.world.update(race.time, dt, race.weather, race.humans.map((e) => e.boat));
    const pull = new Map(); for (const h of race.humans) if (h.draftOf) pull.set(h.draftOf, Math.max(pull.get(h.draftOf) || 0, 0.25 + 0.75 * h.boat.draft));
    race.entries.forEach((e, i) => { this._events(e, this.boatViews[i]); this.boatViews[i].update(dt, race.time, pull.get(e) || 0); this._machine(e.player, this.boatViews[i], race.time); });
    this.ghostView?.update(dt, race.clock, race.time, race.humans[0].boat);
    this.audio.tick();
    this.chaosView.update(dt, race.time, pull); this.toysView.update(dt, race.time); this._traffic(race); this._weather(race); this._water(race);
    this.crashView.update(race.time, dt); this.pickupView.update(race.time); this.dramaView.update(race.time, dt); this.sprintView?.update(dt, race.time);
    this.world.particles.flush();
    if (this.state !== 'race' && this.state !== 'results') { this.audio.engines([]); this.audio.traffic([]); this.audio.weather(null); return; }
    this.audio.engines(this.state === 'race' ? race.humans.map((e) => e.boat).filter((b) => !b.gone) : []);
    const c = race.clock < -3 ? '' : race.clock < 0 ? String(Math.ceil(-race.clock)) : 'GO';
    if (c !== this.count) { this.count = c; if (c) this.audio.countdown(c); }
    if (this.state === 'race') this._remarks(race);
    if (this.state === 'race' && race.humansDone) {
      this.doneAt ??= race.time;
      if (race.time - this.doneAt > 3.2) { this.state = 'results'; this.resultsAt = this.time; this.menu.results(race); this.audio.resultsScene(race.rival?.rival, !!race.beaten); }
    }
    if (this.state === 'results' && Math.floor(this.time) !== this.tick) { this.tick = Math.floor(this.time); this.menu.refresh?.(); }
  }

  /** Transformations: what each player's boat just moved, locked or fired up, as sound, a nudge and steam. */
  _machine(player, view, time) {
    const { model, boat } = view, race = this.state === 'race';
    for (const c of model.cues) {
      const last = c.do === 'ready', lock = c.do === 'lock' || last;
      if (c.do === 'lock' && race) view.clunk(time, c.stage === c.of - 1);
      if (player < 0 || this.race?.attract || !(race || this.state === 'boats' || this.state === 'garage')) continue;
      this.audio.machine(c, boat.def, this.players);
      if (race && lock && !last) { this.cams[player]?.bump(0.2 + 0.08 * c.stage); this.input.rumble(player, this.players, 0.22 + 0.1 * c.stage); }
    }
  }

  /** Police, tour boats and creatures: warnings, horns, splashes and the noise they make going by. */
  _traffic(race) {
    const on = this.state === 'race', { events, live } = race.chaos;
    for (const { type, v, player } of events) {
      if (type === 'leap' || type === 'dive') this.chaosView.splash(v, race.time, type === 'dive' ? 1 : 0.7);
      if (!on) continue;
      if (type === 'warn') { this.huds[player]?.warn(v); this.audio.hail(v.type); }
      if (type === 'dive' && this._ears(race, v) < 130) this.audio.play('splashdown', 0.75);
    }
    events.length = 0;
    this.audio.traffic(on ? [...live.map((v) => ({ type: v.type, near: this._ears(race, v), on: v.behavior !== 'breach' || v.speed > 0 })), ...this._roar(race)] : []);
  }
  /** The nearest whirlpool, for whoever is closest to it. */
  _roar(race) { const near = Math.min(...race.toys.pools.map((p) => Math.max(0, this._ears(race, p) - p.r * 0.6))); return near < 160 ? [{ type: 'pool', near, on: true }] : []; }
  /** Wave machines: a horn as one gets ready, and the slam of its first wave. Whirlpools gurgle a warning, once per player and lap (hud.js). */
  _water({ toys, humans, clock }) {
    if (this.state === 'race' && clock > 0) {
      for (const { type, toy } of toys.events) {
        const near = Math.min(...humans.filter((e) => e.finishTime === null).map((e) => Math.hypot(e.boat.x - toy.x, e.boat.z - toy.z)));
        if (near < 260) this.audio.play(type === 'tell' ? 'waveHorn' : 'waveSlam', 1 / (1 + (near / 90) ** 2));
      }
      for (const h of this.huds) if (h.newPool) { h.newPool = false; this.audio.play('poolWarn'); }
    }
    toys.events.length = 0;
  }
  /** Warnings, wind, rain and thunder. */
  _weather({ weather: w }) {
    const on = this.state === 'race';
    for (const ev of w.events) {
      if (!on) continue;
      if (ev.type === 'warn') { this.huds.forEach((h) => h.forecast(ev)); this.audio.play(ev.phase === 'clearing' || ev.phase === 'calm' ? 'fair' : 'foul'); }
      if (ev.type === 'gust') this.audio.play('gust', w.now.windStrength);
      if (ev.type === 'flash') this.audio.play('thunder', ev.far);
    }
    w.events.length = 0;
    this.audio.weather(on ? { rain: w.now.rainIntensity, wind: w.wind.level } : null);
  }
  /** Metres from whichever player is closest. */
  _ears(race, v) { return Math.min(...race.humans.map((h) => Math.hypot(h.boat.x - v.x, h.boat.z - v.z))); }

  _events(e, view) {
    const human = e.player >= 0 && !this.race.attract;
    for (const ev of e.boat.events) {
      if (ev.type === 'land') { view.splash(this.race.time, ev.power, true); if (ev.fall > 12) view.plunge(this.race.time, clamp(ev.fall / 45, 0.35, 1)); }
      else if (ev.type === 'smash') view.splash(this.race.time, ev.power);
      else if (ev.type === 'activate') view.collect(this.race.time, 'green');
      else if (ev.type === 'eye') view.collect(this.race.time, 'gold');
      else if (ev.type === 'hit') view.splash(this.race.time, ev.power * 0.4);
      else if (ev.type === 'pickup') view.collect(this.race.time, ev.tier);
      else if (ev.type === 'ring') view.collect(this.race.time, ev.hidden ? 'green' : 'gold');
      else if (ev.type === 'finish') this.sprintView?.celebrate(this.race.time, e);
      else if (ev.type === 'jump') view.jump(this.race.time, ev.power);
      else if (ev.type === 'crash') { this.crashView.blow(this.race.time, e, ev, human); if (this.state === 'race') this._boom(human ? 0 : this._ears(this.race, e.boat)); }
      else if (ev.type === 'reborn') { view.trail.length = 0; this.crashView.back(this.race.time, e); }
      if (!human) continue;
      if (ev.type === 'finish' && this.race.trial) this._timed(e, this.race.trial);
      this.huds[e.player]?.event(ev);
      if (ev.type === 'eye' && this._keeps) this.finds.add(this.race.track.def, ev.index);
      if (this.state !== 'race') continue;
      this._sound(ev);
      if (ev.type === 'land' || ev.type === 'hit') { this.cams[e.player]?.bump(ev.power * (ev.type === 'hit' ? 1 : 0.8) + (ev.fall > 12 ? 0.55 : 0)); this.input.rumble(e.player, this.players, ev.power); }
      if (ev.type === 'crash') { this.cams[e.player]?.bump(1.5); this.input.rumble(e.player, this.players, 1); }
      if (ev.type === 'smash') { this.cams[e.player]?.bump(0.9); this.input.rumble(e.player, this.players, 0.9); }
      if (ev.type === 'pickup' || ev.type === 'eye' || ev.type === 'activate' || ev.type === 'ring') this.input.rumble(e.player, this.players, 0.25);
      if (ev.type === 'jump') { this.cams[e.player]?.bump(0.4 * ev.power); this.input.rumble(e.player, this.players, 0.35); }
      if (ev.type === 'whirl') { this.cams[e.player]?.bump(0.5); this.input.rumble(e.player, this.players, 0.6); }
      if (ev.type === 'surf') this.input.rumble(e.player, this.players, 0.3);
      if (ev.type === 'draft') this.input.rumble(e.player, this.players, 0.12);
      if (ev.type === 'boostStart') this.cams[e.player]?.bump(0.35);
      if ((ev.type === 'respawn' || ev.type === 'reborn') && this.cams[e.player]) this.cams[e.player].ready = false;
    }
    e.boat.events.length = 0;
  }

  /** An explosion `far` metres away, out of sounds there already are: wood and steel breaking, water thrown up, and the boom that rolls after it. */
  _boom(far) { if (far > 260) return; const near = 1 - far / 260; this.audio.play('smash', 0.25 + 0.75 * near); this.audio.play('thunder', 0.75 * (1 - near)); if (near > 0.5) { this.audio.play('splashdown', near); this.audio.play('hit', near); } }

  /** The clock has stopped. Random courses come and go, so their times last as long as the page. */
  _timed(e, trial) { trial.result = this.trials.finish(trial.course, e.boat.def.id, e.finishTime, trial.run, this._keeps); }

  /** After the events, so a final lap or finish in the same frame goes first. The audio side does the throttling. */
  _remarks(race) {
    const racing = race.clock > 0 ? race.humans.filter((e) => e.finishTime === null) : [];
    if (racing.some((e) => e.wrongWay > WRONG_WAY)) this.audio.remark('wrong-way');
    if (racing.some((e) => e.boat.airTime > (e.boat.hop ? BIG_HOP : BIG_AIR))) this.audio.remark('big-air');
    if (this.armed) this.audio.remark('boost');
    this.armed = false;
  }

  /** The announcer speaks for the first player to get there. The rest get their own jingle. */
  _sound(ev) {
    if (ev.type === 'checkpoint' && ev.last) { if (!this.lastLapCalled) { this.lastLapCalled = true; this.audio.finalLeg(); } else this.audio.play('checkpoint'); }
    else if (ev.type === 'lap' && ev.last && !this.lastLapCalled) { this.lastLapCalled = true; this.audio.finalLap(); }
    else if (ev.type === 'finish' && !this.finishCalled) { this.finishCalled = true; this.audio.finish(this.race.rings || this.race.trial ? 0 : ev.rank); }       // points decide in Ring Master, and they aren't all in yet; alone there is no place to call
    else this.audio.play(ev.type === 'pickup' && ev.tier === 'red' ? 'pickupRed' : ev.type, ev.power);
    if (ev.type === 'pickup' && ev.fresh) this.armed = true;
    if (ev.type === 'land' && ev.fall > 12) this.audio.play('splashdown', clamp(ev.fall / 45, 0.4, 1));
  }

  _attractView(dt) {
    const b = this.race.order[1].boat;
    // Follow one boat for a while; the running order changes too often to track.
    this.focus ||= { boat: b, x: b.x, y: 0, z: b.z };
    const f = this.focus, t = this.race.time;
    f.x = f.boat.x; f.z = f.boat.z; f.y = damp(f.y, f.boat.y, 3, dt);
    const aspect = this.w / this.h;
    if (this.state === 'title' && aspect > 1.2) {
      // Running alongside, off the bow, with the boat in the clear water left of the menu. The camera swings with it, but lazily.
      const yaw = f.boat.yaw; f.yaw = f.yaw === undefined ? yaw : f.yaw + wrapAngle(yaw - f.yaw) * (1 - Math.exp(-1.6 * dt));
      orbit(this.menuCam, f, 0, aspect, { radius: 11.5, height: 2.5 + 0.5 * Math.sin(t * 0.23), phase: f.yaw + 0.8 + 0.4 * Math.sin(t * 0.16), fov: 40, lookY: 1.1 });
      this.menuCam.translateX(2.75 * Math.min(aspect, 2.1));
    } else orbit(this.menuCam, f, t, aspect, { radius: 17, height: 4.2 + Math.sin(t * 0.13), speed: 0.11, phase: this.world.track.at(0).yaw + 2.6, fov: aspect < 1 ? 62 : 48, lookY: this.state === 'title' ? 3 : 1.5 });
    this.views = [{ rect: [0, 0, 1, 1], cam: this.menuCam, focus: f }];
  }

  _raceView(dt) {
    const t = this.race.time;
    if (this.intro) {                              // one shot of the rival's boat for everybody, moving in from the bow
      const b = this.race.rival.boat, aspect = this.w / this.h, k = clamp(1 + (this.race.clock + COUNTDOWN) / INTRO, 0, 1);
      orbit(this.menuCam, b, 0, aspect, { radius: (aspect < 1 ? 15 : 13) - 2 * k, height: 1.6 + 1.1 * k, phase: b.yaw - 0.95 + 0.62 * k, fov: 40, lookY: aspect < 1 ? 0.4 : -1.5 });
      if (aspect > 1) this.menuCam.translateX(-1);       // the card has the bottom left of the screen
      this.views = [{ rect: [0, 0, 1, 1], cam: this.menuCam, focus: b }]; return;
    }
    this.views = this.race.humans.map((e, i) => {
      const r = this.rects[i], aspect = (r[2] * this.w) / (r[3] * this.h);
      if (dt > 0 || !this.cams[i].ready) this.cams[i].update(dt, e.boat, t, aspect, this.inputs?.[e.player]?.back && e.finishTime === null);
      else { this.cams[i].camera.aspect = aspect; this.cams[i].camera.updateProjectionMatrix(); }
      this.huds[i]?.update();
      return { rect: r, cam: this.cams[i].camera, focus: e.boat, entry: e };
    });
  }

  _boatsFrame(dt) {
    const t = this.time, w = {}, n = this.show.length, rects = columns(n), ready = (p) => this.state === 'boats' && this.ready[p];
    this.world.update(t, dt);
    this.views = this.show.map((b, p) => {
      waveSample(b.x, b.z, t, w);
      b.y = w.h - 0.2;
      const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
      b.pitch = Math.atan(w.dx * fx + w.dz * fz) * 0.8; b.roll = Math.atan(w.dx * fz - w.dz * fx) * 0.6;
      // Every boat shows off its transformation, again and again. You hear it the first time only.
      b.seen += dt; b.boosting = ready(p); b.boost = ready(p) || (b.seen > 0.7 && (b.seen - 0.7) % 6.5 < 3.4) ? 1 : 0;
      this.showViews[p].update(dt, t); this._machine(ready(p) || b.seen < 6 ? p : -1, this.showViews[p], t);
      const aspect = (this.w / n) / this.h;
      const near = aspect < 0.6 ? 17 : aspect < 1 ? 14 : 10.5;
      orbit(this.cams[p], b, t, aspect, { radius: near, height: 2.9, speed: 0.35, phase: b.yaw + 0.7 + p, fov: 42, lookY: aspect < 1 ? -1.6 : -0.7 });
      return { rect: rects[p], cam: this.cams[p], focus: b };
    });
    this.world.particles.flush();
  }

  _render() {
    const { renderer: r, world, w, h } = this;
    if (!world) return;
    const u = world.uniforms, P = world.particles.uniforms;
    r.info.autoReset = false; r.info.reset();
    this._applyTier();
    // Behind menus the glow is held back so panels and type stay clean.
    const calm = this.state === 'race' || this.state === 'pause' ? 1 : 0.6;
    const look = { strength: calm * (world.theme.night ? 1 : world.theme.sunset ? 0.8 : 0.75), threshold: world.theme.night ? 0.75 : 1.05,
      wet: this.state === 'race' || this.state === 'pause' ? u.uRain.value : 0, clock: this.race?.time || 0 };
    const lod = 58 * ({ high: 42, medium: 24, low: 14 }[this.tier]) / Math.sqrt(this.views.length);          // boats further off than this are drawn from their lighter cut
    for (const { rect: [x, y, vw, vh], cam, focus, entry } of this.views) {
      const px = Math.round(x * w), py = Math.round(y * h), pw = Math.round((x + vw) * w) - px, ph = Math.round((y + vh) * h) - py;
      if (pw < 2 || ph < 2) continue;
      r.setViewport(px, h - py - ph, pw, ph); r.setScissor(px, h - py - ph, pw, ph);
      // Slide the dense part of the water grid ahead of this camera, in whole cells.
      cam.updateMatrixWorld();
      const e = cam.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, c = 2.2;
      u.uCenter.value.set(Math.round((cam.position.x - (e[8] / l) * 32) / c) * c, Math.round((cam.position.z - (e[10] / l) * 32) / c) * c);
      P.uScale.value = (ph * r.getPixelRatio()) / (2 * Math.tan((cam.fov * Math.PI) / 360));
      // Hide any boat that has drifted into this camera's lap.
      for (const v of [...this.boatViews, ...this.showViews]) {
        const away = Math.hypot(v.boat.x - cam.position.x, v.boat.y - cam.position.y, v.boat.z - cam.position.z);
        v.model.group.visible = !v.boat.gone && !v.blink && (v.boat === focus || away > 6.5);
        v.model.far?.(away * cam.fov > lod);          // measured by its size on screen, so a zoom counts
      }
      this.rivalTag?.aim(cam, focus); this.chaosView?.clip(cam); if (entry) { this.ringView?.show(entry, this.race.time); this.sprintView?.show(entry); }
      world.travel(focus); world.clip(cam); this.pickupView?.clip(cam);
      world.aim(cam, focus); world.weather.aim(focus);
      this.post.render(world.scene, cam, pw, ph, look);
    }
    this.post.endFrame();
  }

  _size() {
    this.resized = false;
    this.w = this.app.clientWidth || innerWidth; this.h = this.app.clientHeight || innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75) * this.pixelScale);
    this.renderer.setSize(this.w, this.h);
    if (this.rects) this.touch.place(this.rects[0], this.w, this.h);
  }

  // ---- graphics quality ----
  get tier() { return this.quality === 'auto' ? TIER_ORDER[this.autoTier] : this.quality; }
  get qualityLabel() { return this.quality === 'auto' ? `AUTO (${this.tier.toUpperCase()})` : this.quality.toUpperCase(); }
  setQuality(q) {
    this.quality = q; this.autoTier = 0; this.pixelScale = 1; this.slow = 0;
    writeStore('stormwake.quality', q); this._size();
  }
  cycleQuality() {
    this.setQuality(QUALITY[(QUALITY.indexOf(this.quality) + 1) % QUALITY.length]);
    this.audio.play('move'); this.menu.qualityChanged();
    this.huds.forEach((h) => h.pop(`GRAPHICS ${this.qualityLabel}`));
  }
  _applyTier() {
    const t = TIERS[this.tier], size = t.shadow[this.views.length > 2 ? 1 : 0], key = `${this.tier}:${size}`;
    this.post.setTier(this.tier);
    if (this.shadowKey === key) return;
    this.shadowKey = key; this.world.setShadows(size, t.plants); this.world.weather.detail = this.tier === 'low' ? 0.45 : 1;
  }

  // Too slow? Trade resolution first, then (on AUTO) a whole quality tier, then more resolution.
  _adapt(raw) {
    // One huge gap is a tab switch or a hitch. Several in a row is a machine that is really struggling.
    this.stalls = raw > 0.5 ? (this.stalls || 0) + 1 : 0;
    if (this.state !== 'race' || (this.stalls && this.stalls < 3)) return;
    this.slow = clamp(this.slow + (raw > 0.021 ? Math.min(raw, 0.5) : -raw * 0.7), 0, 5);
    if (this.slow <= 1.5) return;
    const floor = { high: 0.8, medium: 0.66, low: 0.5 }[this.quality === 'auto' ? this.tier : 'low'];
    if (this.pixelScale > floor) this.pixelScale = Math.max(floor, this.pixelScale * 0.82);
    else if (this.quality === 'auto' && this.autoTier < TIER_ORDER.length - 1) this.autoTier++;
    else return;
    this.slow = 0; this._size();
  }
}
