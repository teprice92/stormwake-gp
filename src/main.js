import { loadContent } from './engine/content.js';
import { Game, QUALITY } from './engine/game.js';
import { LEVELS } from './engine/difficulty.js';
import { applyUpdate, registerWorker } from './engine/pwa.js';

const app = document.querySelector('#app'), boot = document.querySelector('#boot');

async function run() {
  if (await applyUpdate()) return;   // a new release is ready and the page is reloading into it
  // Canvas banners use the display face, so give it a moment to arrive.
  const font = document.fonts?.load?.('italic 800 60px "Barlow Condensed"').catch(() => {});
  const [content] = await Promise.all([loadContent(), Promise.race([font, new Promise((r) => setTimeout(r, 1500))])]);
  const game = new Game(app, content);
  window.STORMWAKE = game; // handy for debugging and smoke tests
  game.start();
  boot.remove();

  // Quick start: ?race=2&track=mango-bay&rules=arcade&ai=hard, or ?trial&track=mango-bay&boat=skipper
  const q = new URLSearchParams(location.search);
  if (QUALITY.includes(q.get('quality'))) game.quality = q.get('quality');   // not saved
  if (LEVELS.some((l) => l.id === q.get('ai'))) game.difficulty = q.get('ai');   // nor this
  if (q.has('crashes')) game.crashes = q.get('crashes') !== 'off';
  if (q.has('race') || (q.has('trial') && game.trials)) {
    const find = (list, id) => Math.max(0, list.findIndex((o) => o.id === id));
    game.trial = !q.has('race');
    game.players = game.trial ? 1 : Math.min(4, Math.max(1, Number(q.get('race')) || 2));
    if (q.has('boat')) game.boatIndex[0] = find(game.fleet, q.get('boat'));
    if (q.get('track') === 'random' && content.randomTrack) {
      if (q.has('seed')) game.seed = Number(q.get('seed')) || 0;
      game.trackIndex = game.trackList().length - 1;
    } else game.trackIndex = find(game.trackList().map((t) => t.def), q.get('track'));
    game.rulesIndex = find(content.rules, q.get('rules'));
    if (q.get('split') === 'columns') game.split = 'columns';
    game.startRace();
  } else if (q.has('editor')) game.toEditor();
}

registerWorker();
run().catch((e) => {
  console.error(e);
  boot.textContent = /webgl/i.test(e.message)
    ? 'This browser could not start WebGL. Turn on hardware acceleration, or try another browser.'
    : `Stormwake could not start: ${e.message}`;
});
