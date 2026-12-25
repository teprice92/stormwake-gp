// Stormwake GP service worker: offline play.
// BUMP VERSION ON EVERY RELEASE. Installed copies keep the old files until this file changes.
const VERSION = '0.16.0';
// Music is megabytes, so it has its own cache that survives releases. Bump this only when a file in assets/audio/ is replaced.
const AUDIO_VERSION = '1';

// Files in assets/audio/ are not listed: each is cached the first time it plays.
// Everything a first visit needs to start offline. addAll is all or nothing: one wrong path and the worker won't install.
const FILES = `
./
manifest.webmanifest
assets/logo.b64.txt
assets/apple-touch-icon.png.b64.txt
assets/icon-192-maskable.png.b64.txt
assets/icon-192.png.b64.txt
assets/icon-512-maskable.png.b64.txt
assets/icon-512.png.b64.txt
src/content/boats.js
src/content/generate.js
src/content/rivals.js
src/content/rules.js
src/content/schema.js
src/content/tracks.js
src/engine/ai.js
src/engine/audio.js
src/engine/audioAssets.js
src/engine/boat.js
src/engine/boatBoss.js
src/engine/boatGeo.js
src/engine/boatKit.js
src/engine/boatLivery.js
src/engine/boatModel.js
src/engine/boatShapes.js
src/engine/boatView.js
src/engine/chaos.js
src/engine/chaosView.js
src/engine/content.js
src/engine/customTracks.js
src/engine/difficulty.js
src/engine/drama.js
src/engine/dramaView.js
src/engine/editor.js
src/engine/engineSound.js
src/engine/finds.js
src/engine/fullscreen.js
src/engine/game.js
src/engine/ghostView.js
src/engine/glsl.js
src/engine/hud.js
src/engine/input.js
src/engine/menu.js
src/engine/music.js
src/engine/particles.js
src/engine/pickups.js
src/engine/pickupView.js
src/engine/post.js
src/engine/pwa.js
src/engine/race.js
src/engine/rings.js
src/engine/ringView.js
src/engine/rivals.js
src/engine/rivalView.js
src/engine/sfx.js
src/engine/sky.js
src/engine/sprint.js
src/engine/sprintView.js
src/engine/stages.js
src/engine/stubs.js
src/engine/style.css
src/engine/terrain.js
src/engine/touch.js
src/engine/track.js
src/engine/trial.js
src/engine/unlocks.js
src/engine/util.js
src/engine/version.js
src/engine/view.js
src/engine/water.js
src/engine/waterToys.js
src/engine/waterToysView.js
src/engine/waves.js
src/engine/weather.js
src/engine/weatherView.js
src/engine/world.js
src/main.js
vendor/addons/postprocessing/EffectComposer.js
vendor/addons/postprocessing/MaskPass.js
vendor/addons/postprocessing/OutputPass.js
vendor/addons/postprocessing/Pass.js
vendor/addons/postprocessing/RenderPass.js
vendor/addons/postprocessing/ShaderPass.js
vendor/addons/postprocessing/UnrealBloomPass.js
vendor/addons/shaders/CopyShader.js
vendor/addons/shaders/LuminosityHighPassShader.js
vendor/addons/utils/BufferGeometryUtils.js
vendor/three.module.js
`.trim().split('\n');

const SCOPE = new URL(self.registration.scope);
// Cache storage is shared by every site on the origin (all of <user>.github.io), so the name carries the scope.
const PREFIX = `stormwake-gp:${SCOPE.pathname}:`;
const CACHE = PREFIX + VERSION, AUDIO = `${PREFIX}audio-${AUDIO_VERSION}`;
// While developing, edits must show up on reload: try the network first there.
const DEV = ['localhost', '127.0.0.1', '[::1]'].includes(SCOPE.hostname);
const GAME = ['src/', 'vendor/', 'assets/', 'manifest.webmanifest'].map((p) => SCOPE.pathname + p);

self.addEventListener('install', (e) => {
  // 'reload' skips the HTTP cache, which could otherwise hand a new release old files.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const old = (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== CACHE && k !== AUDIO);
    await Promise.all(old.map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// A new release waits, so a running game never mixes versions. The page asks for the switch as it starts (pwa.js).
self.addEventListener('message', (e) => { if (e.data === 'activate') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== SCOPE.origin) return;
  // The game page itself, whatever its query (?race=2&...).
  const page = request.mode === 'navigate' && [SCOPE.pathname, `${SCOPE.pathname}index.html`].includes(url.pathname);
  // PWA icons ship as base64 text (the push tooling is text-only); decode on the fly.
  if (/\/assets\/(icon-[^/]+|apple-touch-icon)\.png$/.test(url.pathname)) { e.respondWith(icon(url)); return; }
  if (url.pathname.startsWith(`${SCOPE.pathname}assets/audio/`)) { e.respondWith(answer(request, url.origin + url.pathname, AUDIO)); return; }
  if (page || GAME.some((p) => url.pathname.startsWith(p))) e.respondWith(answer(request, page ? SCOPE.href : url.origin + url.pathname));
});

async function answer(request, key, name = CACHE) {
  const cache = await caches.open(name);
  if (!DEV) { const hit = await cache.match(key); if (hit) return hit; }
  try {
    // Music outlives releases, so check it with the server instead of trusting the browser's own cache.
    const res = await fetch(request, name === AUDIO ? { cache: 'no-cache' } : undefined);
    if (res.status === 200 && !res.redirected) await cache.put(key, res.clone()).catch(() => {});
    return res;
  } catch (err) {
    const hit = await cache.match(key);
    if (hit) return hit;
    throw err;
  }
}

async function icon(url) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(url.href);
  if (hit && !DEV) return hit;
  const txt = await (await answer(new Request(url.href + '.b64.txt'), url.href + '.b64.txt')).text();
  const bin = atob(txt.replace(/\s/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const res = new Response(bytes, { headers: { 'Content-Type': 'image/png' } });
  await cache.put(url.href, res.clone()).catch(() => {});
  return res;
}
