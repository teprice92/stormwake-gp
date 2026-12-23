// Install prompt, iOS hint and service worker registration. See "Install and offline" in ENGINE-NOTES.md.
import { readStore, writeStore } from './customTracks.js';

const HINT_KEY = 'stormwake.iosHintDismissed';
const standalone = () => navigator.standalone === true || ['standalone', 'fullscreen', 'minimal-ui'].some((m) => matchMedia(`(display-mode: ${m})`).matches);
// iPadOS reports itself as a Mac, but no Mac has a touch screen.
const ios = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** What the title screen should offer. `mode` is 'prompt', 'ios' or null. */
class Install {
  constructor() {
    this.event = null; this.onChange = null;
    this.launchedInstalled = standalone();     // read once: entering fullscreen also changes display-mode
    addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); this._set(e); });
    addEventListener('appinstalled', () => this._set(null));
  }
  _set(e) { this.event = e; this.onChange?.(); }

  get mode() {
    if (this.launchedInstalled) return null;
    if (this.event) return 'prompt';
    return ios() && !readStore(HINT_KEY) && !this.dismissed ? 'ios' : null;
  }

  /** The button's action: open the browser's install dialog, or put the iOS hint away for good. */
  async act() {
    if (this.mode === 'ios') { this.dismissed = true; writeStore(HINT_KEY, true); this.onChange?.(); return; }
    const e = this.event; if (!e) return;
    try { await e.prompt(); } catch (err) { console.warn(`[stormwake] install prompt refused (${err.message})`); return; }
    if (this.event === e) this._set(null);     // each event works once, whatever the answer was
  }
}
export const install = new Install();          // created at import: the browser's event can come before the game is up

const canServe = () => 'serviceWorker' in navigator && /^https?:$/.test(location.protocol);

/**
 * If the last visit downloaded a new release, switch to it before the game starts.
 * Resolves true when the page is about to reload.
 */
export async function applyUpdate() {
  if (!canServe()) return false;
  try {
    const waiting = (await navigator.serviceWorker.getRegistration())?.waiting;
    if (!waiting || !navigator.serviceWorker.controller) return false;
    const swapped = new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', () => r(true), { once: true }));
    waiting.postMessage('activate');
    if (!(await Promise.race([swapped, new Promise((r) => setTimeout(() => r(false), 3000))]))) return false;
    location.reload();
    return true;
  } catch (e) { console.warn(`[stormwake] update check failed (${e.message})`); return false; }
}

export function registerWorker() {
  if (!canServe()) return;
  // Relative to the page, so the scope is right under /stormwake-gp/ and at a server root.
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .catch((e) => console.warn(`[stormwake] offline play unavailable (${e.message})`));
}
