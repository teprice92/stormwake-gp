// Fullscreen API wrapper: standard names first, then the webkit prefix (older Safari, iPad).

/**
 * Fullscreen for one element. `supported` is false where the browser can't do it
 * for a page (iPhone Safari, iframes without permission), so callers can hide the control.
 */
export class Fullscreen {
  /** @param onChange (on, asked) `asked` is false when the browser left by itself, e.g. on Esc. */
  constructor(el, onChange) {
    this.el = el; this.leaving = false;
    this.enter = el.requestFullscreen || el.webkitRequestFullscreen;
    this.leave = document.exitFullscreen || document.webkitExitFullscreen;
    this.supported = !!(this.enter && this.leave && (document.fullscreenEnabled || document.webkitFullscreenEnabled));
    if (!this.supported) return;
    const changed = () => { const { on } = this, asked = on || this.leaving; if (!on) this.leaving = false; onChange(on, asked); };
    document.addEventListener('onfullscreenchange' in document ? 'fullscreenchange' : 'webkitfullscreenchange', changed);
  }

  get on() { return this.supported && !!(document.fullscreenElement || document.webkitFullscreenElement); }

  /** Resolves false if the browser refused, as it does for gamepad presses: they don't count as a user gesture. */
  async toggle() {
    if (!this.supported) return false;
    try {
      // The prefixed calls return nothing, so awaiting them is harmless.
      if (this.on) { this.leaving = true; await this.leave.call(document); }
      else { this.leaving = false; await this.enter.call(this.el, { navigationUI: 'hide' }); }
      return true;
    } catch (e) {
      this.leaving = false;
      console.warn(`[stormwake] fullscreen refused (${e.message})`);
      return false;
    }
  }
}
