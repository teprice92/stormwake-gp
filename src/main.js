import { loadContent } from './engine/content.js';
import { Game } from './engine/game.js';

const app = document.querySelector('#app'), boot = document.querySelector('#boot');

async function run() {
  // Canvas banners use the display face, so give it a moment to arrive.
  const font = document.fonts?.load?.('italic 800 60px "Barlow Condensed"').catch(() => {});
  const [content] = await Promise.all([loadContent(), Promise.race([font, new Promise((r) => setTimeout(r, 1500))])]);
  const game = new Game(app, content);
  window.STORMWAKE = game; // handy for debugging and smoke tests
  game.start();
  boot.remove();

  // Quick start: ?race=2&track=mango-bay&rules=arcade
  const q = new URLSearchParams(location.search);
  if (q.has('race')) {
    const find = (list, id) => Math.max(0, list.findIndex((o) => o.id === id));
    game.players = Math.min(4, Math.max(1, Number(q.get('race')) || 2));
    if (q.get('track') === 'random' && content.randomTrack) {
      if (q.has('seed')) game.seed = Number(q.get('seed')) || 0;
      game.trackIndex = content.tracks.length;
    } else game.trackIndex = find(content.tracks, q.get('track'));
    game.rulesIndex = find(content.rules, q.get('rules'));
    if (q.get('split') === 'columns') game.split = 'columns';
    game.startRace();
  }
}

run().catch((e) => {
  console.error(e);
  boot.textContent = /webgl/i.test(e.message)
    ? 'This browser could not start WebGL. Turn on hardware acceleration, or try another browser.'
    : `Stormwake could not start: ${e.message}`;
});
