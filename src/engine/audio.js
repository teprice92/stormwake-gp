import { clamp } from './util.js';
import { readStore, writeStore } from './customTracks.js';
import { AudioAssets } from './audioAssets.js';
import { Music } from './music.js';
import { Sfx } from './sfx.js';
import { AmbienceVoice, EngineVoice, TrafficVoice, WeatherVoice, engineLoops } from './engineSound.js';
import { LOOPS, MACHINE, SHOTS, kindOf } from './soundSlots.js';

// Announcer lines. MAIN ones always get through. CHATTER only speaks into silence, and is cut off by a main line.
const MAIN = ['3', '2', '1', 'go', 'final-lap', 'finish'];
const COUNT = MAIN.slice(0, 4);
const PLACES = Array.from({ length: 10 }, (_, i) => `finish-${i + 1}`);
const CHATTER = { boost: 20, 'big-air': 20, 'wrong-way': 12 };      // seconds before the same one may be heard again
const CHATTER_GAP = 5;                                              // and between any two, except the warning
const TITLE_WAIT = 2500;                                            // ms after the press; later than this it would come out of nowhere
const CUT = 0.04;                                                   // seconds to fade out an interrupted line
const WORDS = { 3: 'three', 2: 'two', 1: 'one' };
/** File names for a line, best first: the count can be spelled either way. */
const files = (line) => (WORDS[line] ? [`voice-${WORDS[line]}`, `voice-${line}`] : [`voice-${line}`]);
const DEFAULTS = { music: 7, sfx: 8, voice: 8, ambience: 8 };          // out of 10
const level = (v, at) => (v / at) ** 2;         // 1 at the default setting
const MUSIC = 0.6, SFX = 0.5, VOICE = SFX * 0.9;
// How the newer buses sit beside the older ones, unless the content says otherwise (SOUND_MIX). Only the ratios are used, so its scale is its own.
const MIX = { music: 0.32, ambience: 0.18, announcer: 0.9, rival: 0.85 };
const MENU = ['menu-move', 'menu-ok', 'menu-back'], EFFECTS = [...Object.keys(SHOTS), ...Object.keys(MACHINE), ...Object.keys(LOOPS)];
const LINES = ['final-stretch', 'rival-beaten'];                    // spoken only when recorded

/**
 * Everything audible. Any sound may be a recording (soundSlots.js, audioAssets.js) or not: effects then have a stand-in made in code,
 * and music, speech and ambience something else to fall back on, or silence.
 *
 *   effects, engines -> duck -> sfx volume ------\
 *   announcer, rivals ---------> voice volume ----> compressor -> master -> limiter -> out
 *   ambience ---------> duck -> ambience volume -/                /
 *   music -> muffle -> dip -> duck -> music volume --------------/
 */
export class Audio {
  constructor() {
    this.muted = false; this.voices = []; this.passing = new Map(); this.line = null; this.paused = false; this.engineAt = 0;
    this.mix = MIX; this.queued = null; this.place = null; this.ambience = null;
    this.titleCalled = false; this.titleWait = null; this.said = {}; this.busyUntil = 0;
    try { this.muted = localStorage.getItem('stormwake.muted') === '1'; } catch { /* storage blocked */ }
    const v = readStore('stormwake.volume');
    this.volume = Object.fromEntries(Object.entries(DEFAULTS).map(([k, d]) => [k, Number.isFinite(v?.[k]) ? clamp(Math.round(v[k]), 0, 10) : d]));
    if (v && v.voice === undefined) this.volume.voice = this.volume.sfx;      // until v0.17 the announcer went with the effects
    this.assets = new AudioAssets(new Promise((r) => { this._ready = r; }), { recorded: new URLSearchParams(location.search).get('sounds') !== 'synth' });
    this.music = new Music(this.assets);
    const start = () => this.unlock();
    // For a finger, browsers count the lift as the gesture and not the press, so listen to both.
    for (const t of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(t, start, true);
    // Music would otherwise play on in a hidden tab or a pocketed phone.
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend().catch(() => {}); else this._resume();
    });
  }

  /** `sound`: the content's SOUND, or null. */
  setContent(sound) { this.mix = { ...MIX, ...Object.fromEntries(Object.entries(sound?.SOUND_MIX || {}).filter(([k, m]) => k in MIX && m.gain > 0).map(([k, m]) => [k, m.gain])) }; }
  /** Volume at the default setting, per bus. */
  _base(bus) { return { music: MUSIC, sfx: SFX, voice: VOICE, ambience: (MUSIC * this.mix.ambience) / this.mix.music }[bus]; }

  /** Browsers only allow sound after a key, click or (in some) gamepad button. */
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') this._resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) this._build(new AC());
  }
  _resume() { this.grace = performance.now() + 400; this.ctx.resume().catch(() => {}); }

  _build(c) {
    this.ctx = c; this.grace = performance.now() + 400;
    const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const limit = c.createDynamicsCompressor(); limit.connect(c.destination);
    limit.threshold.value = -6; limit.knee.value = 4; limit.ratio.value = 14; limit.attack.value = 0.002; limit.release.value = 0.12;
    this.master = gain(this.muted ? 0 : 1, limit);
    // Effects have their own compressor, so a crash doesn't make the music pump.
    const comp = c.createDynamicsCompressor(); comp.connect(this.master);
    this.buses = Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, gain(this._base(k) * level(this.volume[k], DEFAULTS[k]), k === 'music' ? this.master : comp)]));
    this.fxDuck = gain(1, this.buses.sfx); this.voiceBus = this.buses.voice; this.ambDuck = gain(1, this.buses.ambience); this.musicVol = this.buses.music;
    this.musicDuck = gain(1, this.musicVol);
    this.muffle = c.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 20000; this.musicDip = gain(1, this.musicDuck); this.muffle.connect(this.musicDip);
    this.take = (slot) => this.assets.take(slot); this.sfx = new Sfx(c, this.fxDuck, this.take);
    this.music.connect(c, this.muffle);
    this._muffle();
    this._ready(c);
  }

  // A suspended context stands still: sounds sent to it pile up and all go off together when it wakes.
  get _live() { return !!this.ctx && !this.muted && (this.ctx.state === 'running' || performance.now() < this.grace); }

  // ---- volume ----
  toggle() {
    this.muted = !this.muted;
    this.master?.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.015);
    try { localStorage.setItem('stormwake.muted', this.muted ? '1' : '0'); } catch { /* storage blocked */ }
    return this.muted;
  }
  /** `bus` is 'music', 'sfx', 'voice' or 'ambience', `v` is 0 to 10. */
  setVolume(bus, v) {
    this.volume[bus] = clamp(Math.round(v), 0, 10); writeStore('stormwake.volume', this.volume);
    if (!this.ctx) return;
    this.buses[bus].gain.setTargetAtTime(this._base(bus) * level(this.volume[bus], DEFAULTS[bus]), this.ctx.currentTime, 0.02);
  }

  /** Something to judge a volume by. Music and ambience are playing anyway. */
  sample(bus) { if (bus === 'voice') this.say('go'); else this.play('move'); }
  get hasAmbience() { return Object.keys(this.assets.clips || {}).some((n) => kindOf(n) === 'ambience'); }

  // ---- what is going on in the game ----
  menuScene() {
    this._scene(true); this.assets.want(MENU);
    if (!this.titleCalled) this._load(['title']);
    this.music.menu();
  }
  editorScene() { this._scene(); this.music.stop(); this._load(MAIN); }
  /** Start downloading once a track is chosen, so its music is there for the countdown. */
  prepareRace(id, place, rival) { this._load(MAIN); this.assets.want(EFFECTS); this.music.prepare(id); this._loadRest(rival); this.assets.want([`ambience-${place}`]); }
  _loadRest(rival) { this._load(PLACES); this._load([...Object.keys(CHATTER), ...LINES]); if (rival) this._load(['intro', 'win', 'lose'].map((l) => `rival-${rival.id}-${l}`)); }
  /** `id` names the music, `place` the ambience, `rival` who is waiting there, if anybody. */
  raceScene(id, place, rival) {
    this._scene(); this.said = {}; this.busyUntil = 0;
    this._load(MAIN); this.assets.want(EFFECTS); this.music.race(id); this._loadRest(rival);    // most urgent first
    this._bakeEngines(); this._ambience(place);
  }
  /** `rival` and `beaten`: who was raced, and whether a player got home first. They have the last word. */
  async resultsScene(rival, beaten) { this._scene(); if (rival) this._queue(`rival-${rival.id}-${beaten ? 'lose' : 'win'}`, 1.4); if (!(await this.music.results())) this.play('podium'); }
  pause(on) { this.paused = on; this._muffle(); this._hush(); this.engines([]); this.traffic([]); this.weather(null); this.ambience?.set(on ? 0.35 : 1); }

  // Left until the first race, whose loading hides the few milliseconds it takes.
  _bakeEngines() { if (this.ctx) this.loops ??= engineLoops(this.ctx); }

  /** `menu`: the title call may run on from one menu screen to the next. */
  _scene(menu = false) {
    this.paused = false; this._muffle(); this.engines([]); this.traffic([]); this.weather(null); this.queued = null; this.place = null; this.ambience?.stop(); this.ambience = null;
    if (!menu) this.titleWait = null;
    if (!menu || this.line?.name !== 'title') this._hush();
  }
  /** The sound of the place, once it is there. */
  async _ambience(place) {
    const mine = (this.place = {}), slot = this.assets.index.then(() => (this.assets.clips?.[`ambience-${place}`] ? `ambience-${place}` : 'ambience-default'));
    const name = await slot; await this.assets.get(name);
    const hit = this.assets.take(name); if (this.place !== mine || !hit || !this.ctx) return;
    this.ambience = new AmbienceVoice(this.ctx, this.ambDuck, hit); if (this.paused) this.ambience.set(0.35);
  }
  _muffle() { if (this.ctx) this.muffle.frequency.setTargetAtTime(this.paused ? 700 : 20000, this.ctx.currentTime, 0.08); }

  // ---- announcer ----
  _load(lines) { for (const f of lines.flatMap(files)) { this.assets.get(f); this.assets.want([f]); } }
  /** One of its takes, if any can play now. Without a list of files there is only the first. */
  _buffer(line) { for (const f of files(line)) { const b = this.assets.take(f)?.buffer || this.assets.peek(f); if (b) return b; } return null; }

  /** Speak a line if its file is loaded, cutting off any other. False means the caller should make a sound instead. */
  say(line) {
    const buffer = this._buffer(line);
    if (!buffer || !this.ctx) return false;
    if (!this._live) return true;
    const c = this.ctx, t = c.currentTime + (this._hush() ? CUT : 0), src = c.createBufferSource(), g = c.createGain();
    src.buffer = buffer; g.gain.value = /^rival-.+-(intro|win|lose)$/.test(line) ? this.mix.rival / this.mix.announcer : 1; src.connect(g); g.connect(this.voiceBus); src.start(t);
    this.line = { name: line, src, g };
    src.onended = () => { g.disconnect(); if (this.line?.src === src) this.line = null; };
    for (const [duck, low] of [[this.musicDuck, 0.35], [this.fxDuck, 0.6], [this.ambDuck, 0.5]]) {
      duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(low, t, 0.03); duck.gain.setTargetAtTime(1, t + buffer.duration, 0.2);
    }
    return true;
  }
  /** Cut off the line being spoken, if there is one. */
  _hush() {
    if (!this.line) return false;
    const t = this.ctx.currentTime, { src, g } = this.line; this.line = null;
    g.gain.setTargetAtTime(0, t, CUT / 5); src.stop(t + CUT);
    for (const duck of [this.musicDuck, this.fxDuck, this.ambDuck]) { duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(1, t, 0.15); }
    return true;
  }

  /** Say something in `wait` seconds, or as soon as whoever is speaking has finished. One at a time; a new scene or the countdown drops it. */
  _queue(line, wait = 0) { if (this.ctx) this.queued = { line, at: this.ctx.currentTime + wait }; }
  /** Every frame. */
  tick() {
    const q = this.queued; if (!q || this.line || this.paused || this.ctx.currentTime < q.at) return;
    this.queued = null; if (this.say(q.line)) this._main(1.5);
  }

  /** The game's name, on the first start press from the title. Once per page load; without a file, just the menu blip. */
  title() {
    if (this.titleCalled) return;
    // That press is often the one that unlocks sound, so the line may still need a moment to decode.
    const by = performance.now() + TITLE_WAIT, wait = (this.titleWait = {});
    this.assets.get('voice-title').then(() => {
      if (this.titleWait !== wait) return;                  // already racing or editing
      this.titleWait = null;
      if (performance.now() < by) this.titleCalled = this.say('title');
    });
  }

  /** Remarks during a race: 'boost', 'big-air' or 'wrong-way'. Safe to call every frame. Dropped, never queued. */
  remark(line) {
    if (!this._live || this.paused || this.line || !this._buffer(line)) return;
    const t = this.ctx.currentTime, since = (l) => t - (this.said[l] ?? -Infinity);
    if (t < this.busyUntil || since(line) < CHATTER[line]) return;
    if (line !== 'wrong-way' && Object.keys(CHATTER).some((l) => since(l) < CHATTER_GAP)) return;
    this.said[line] = t; this.say(line);
  }
  /** A main moment: whether it is spoken or a synth sound, remarks stay out of it. */
  _main(seconds) { if (this.ctx) { this.busyUntil = this.ctx.currentTime + seconds; } }

  /** `n` is '3', '2', '1' or 'GO'. */
  countdown(n) {
    this.queued = null;
    this._main(1.5);
    // Files still arriving at "3" would switch from horn to voice halfway. Decide once per race.
    if (n === '3') this.spoken = COUNT.every((l) => this._buffer(l) || files(l).every((f) => this.assets.settled(f)));
    if (!(this.spoken && this.say(n.toLowerCase()))) this.play(n === 'GO' ? 'go' : 'count');
  }
  finalLap() { this._main(2); this.music.finalLap(); if (!this.say('final-lap')) this.play('lap'); }
  /** Last checkpoint of a sprint: like a last lap, with a line of its own. */
  finalLeg() { this._main(1.5); this.music.finalLap(); if (!this.say('final-stretch')) this.play('lap'); }
  /** The card before a race with a rival: a drum roll, then a word from them. */
  rivalCard(rival) { this.play('rival'); this._queue(`rival-${rival.id}-intro`, 1.3); }
  /** A player got home before the rival. It happens on the line, so the place is called first. */
  rivalDown() { this.play('rivalDown'); this._queue('rival-beaten', 0.8); }
  /** `place` is where the player came in, counting everyone. */
  finish(place) { this._main(2); if (!this.say(`finish-${place}`) && !this.say('finish')) this.play('finish'); }

  /** Try a recording: a file named after its slot. Resolves to the slot, or null if it isn't one. */
  async dropped(file) {
    const slot = file.name.replace(/(\.mp3\.b64)?\.[^.]+$/, '').toLowerCase(); if (!kindOf(slot)) return null;
    this.unlock(); await this.assets.fill(slot, await file.arrayBuffer());
    if (kindOf(slot) === 'voice') this.say(slot.replace(/^voice-/, '').replace(/_\d$/, '')); else if (SHOTS[slot]) this.play(SHOTS[slot].play);
    if (kindOf(slot) === 'ambience' && this.ambience) { this.ambience.stop(); this.ambience = null; this._ambience(slot.slice(9)); }
    return slot;
  }
  /** A loop has come in since these voices were built: they start again with it. */
  _fresh() { if (this.loopsAt === this.assets.loops) return; this.loopsAt = this.assets.loops; for (const v of this.voices) v.stop(); this.voices = []; for (const v of this.passing.values()) v.stop(); this.passing.clear(); this.storm?.stop(); this.storm = null; }

  // ---- effects ----
  play(name, p = 1) { if (this._live) this.sfx.play(name, p); }

  /** Continuous sound for the human boats, called every frame; pass [] to go quiet. */
  engines(boats) {
    if (!this.ctx) return;
    this._fresh();
    while (this.voices.length > boats.length) this.voices.pop().stop();
    if (!boats.length || this.ctx.currentTime - this.engineAt < 0.025) return;
    this.engineAt = this.ctx.currentTime; this._bakeEngines();
    while (this.voices.length < boats.length) this.voices.push(new EngineVoice(this.ctx, this.fxDuck, this.loops, this.sfx.noise, this.take));
    const share = 1 / Math.sqrt(boats.length);
    boats.forEach((b, i) => this.voices[i].update(b, share, 1 + 0.05 * i));
  }

  /** The music steps back for a moment. Separate from the announcer's duck, so the two can overlap. */
  _dip(to, seconds) {
    const g = this.musicDip.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.03); g.setTargetAtTime(1, t + seconds, 0.18);
  }
  /** One move of a transformation (boatModel.js cues). `players`: more boats at once, each a little quieter. */
  machine(cue, def, players = 1) {
    if (!this._live) return;
    if (cue.do === 'move' || cue.do === 'back') this._dip(0.55, cue.seconds + 0.12);
    this.sfx.machine(cue, clamp(def?.stats?.weight ?? 0.5, 0, 1), def?.hull, 1 / Math.sqrt(players));
  }
  /** Siren, ship's horn or roar, as a player gets the warning. */
  hail(type) { if (this._live) { this._dip(0.5, type === 'tour' ? 1.3 : 0.9); this.play(`hail-${type}`); } }
  /** Rain and wind, every frame: { rain, wind }, both 0 to 1. Null goes quiet. */
  weather(w) {
    if (!this.ctx) return;
    if (!w || !(w.rain > 0.01 || w.wind > 0.01)) { this.storm?.stop(); this.storm = null; return; }
    (this.storm ||= new WeatherVoice(this.ctx, this.fxDuck, this.sfx.noise, this.take)).update(w);
  }
  /** Passing traffic, every frame: [{ type, near, on }], with `near` in metres. */
  traffic(list) {
    if (!this.ctx) return;
    for (const [type, voice] of this.passing) if (!list.some((v) => v.type === type)) { voice.stop(); this.passing.delete(type); }
    if (!list.length || this.ctx.currentTime - (this.trafficAt || 0) < 0.025) return;
    this.trafficAt = this.ctx.currentTime; this._bakeEngines();
    for (const v of list) { if (!this.passing.has(v.type)) this.passing.set(v.type, new TrafficVoice(this.ctx, this.fxDuck, this.loops, this.sfx.noise, v.type, this.take)); this.passing.get(v.type).update(v.near, v.on); }
  }
}
