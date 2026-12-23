// Stormwake GP service worker: offline play.
// BUMP VERSION ON EVERY RELEASE. Installed copies keep the old files until this file changes.
const VERSION = '0.2.1';

// Everything a first visit needs to start offline. addAll is all or nothing: one wrong path and the worker won't install.
const FILES = `
./
manifest.webmanifest
assets/logo.b64.txt
src/content/boats.js
src/content/generate.js
src/content/rules.js
src/content/schema.js
src/content/tracks.js
src/engine/ai.js
src/engine/audio.js
src/engine/boat.js
src/engine/boatModel.js
src/engine/boatView.js
src/engine/content.js
src/engine/customTracks.js
src/engine/editor.js
src/engine/fullscreen.js
src/engine/game.js
src/engine/glsl.js
src/engine/hud.js
src/engine/input.js
src/engine/menu.js
src/engine/particles.js
src/engine/post.js
src/engine/pwa.js
src/engine/race.js
src/engine/sky.js
src/engine/stubs.js
src/engine/style.css
src/engine/track.js
src/engine/util.js
src/engine/view.js
src/engine/water.js
src/engine/waves.js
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
const CACHE = PREFIX + VERSION;
// While developing, edits must show up on reload: try the network first there.
const DEV = ['localhost', '127.0.0.1', '[::1]'].includes(SCOPE.hostname);
const GAME = ['src/', 'vendor/', 'assets/', 'manifest.webmanifest'].map((p) => SCOPE.pathname + p);

self.addEventListener('install', (e) => {
  // 'reload' skips the HTTP cache, which could otherwise hand a new release old files.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const old = (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== CACHE);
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
  if (page || GAME.some((p) => url.pathname.startsWith(p))) e.respondWith(answer(request, page ? SCOPE.href : url.origin + url.pathname));
});

async function answer(request, key) {
  const cache = await caches.open(CACHE);
  if (!DEV) { const hit = await cache.match(key); if (hit) return hit; }
  try {
    const res = await fetch(request);
    if (res.status === 200 && !res.redirected) await cache.put(key, res.clone()).catch(() => {});
    return res;
  } catch (err) {
    const hit = await cache.match(key);
    if (hit) return hit;
    throw err;
  }
}
