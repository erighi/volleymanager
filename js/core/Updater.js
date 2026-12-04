import { EventEmitter } from './EventEmitter.js';
import { compareVersions, isValidVersion } from './semver.js';
import { VERSION } from '../version.js';

/**
 * What the three versions say about the page that is open.
 *   running  the version of the code in this page (js/version.js)
 *   active   the version of the service worker (and cache) in control
 *   waiting  the version of a downloaded worker that has not taken over yet
 * -> 'reload'    the active shell differs from this page: reload to use it
 * -> 'available' a newer version is downloaded and waiting
 * -> 'current'   nothing to do
 */
export function assessVersions({ running, active = null, waiting = null }) {
  if (isValidVersion(active) && compareVersions(active, running) !== 0) {
    return { status: 'reload', available: active };
  }
  if (isValidVersion(waiting) && compareVersions(waiting, running) > 0) {
    return { status: 'available', available: waiting };
  }
  return { status: 'current', available: null };
}

const ASK_TIMEOUT_MS = 1500;
const RECHECK_AFTER_MS = 30 * 60 * 1000;

/**
 * Registers the service worker and keeps track of which version is running, which one
 * is installed, and whether a newer one is ready. Emits `change` with the new state.
 *
 * Updating is always the user's choice: a new worker waits until `apply()`, so a
 * match in progress is never reloaded under the scorer's thumb.
 *
 * state: { running, active, available, status, lastCheck }
 *   status     'checking' | 'current' | 'available' | 'reload' | 'unsupported' | 'error'
 *   lastCheck  null | { at: Date, result: 'ok' | 'offline' }
 */
export class Updater extends EventEmitter {
  #registration = null;
  #applying = false;

  constructor({ running = VERSION, workers = globalThis.navigator?.serviceWorker } = {}) {
    super();
    this.workers = workers ?? null;
    this.state = { running, active: null, available: null, status: 'checking', lastCheck: null };
  }

  async start(script = './sw.js') {
    if (!this.workers) return this.#set({ status: 'unsupported' });
    try {
      this.#registration = await this.workers.register(script);
    } catch {
      return this.#set({ status: 'error' });
    }
    const registration = this.#registration;
    registration.addEventListener('updatefound', () => this.#watch(registration.installing));
    this.workers.addEventListener('controllerchange', () => this.#onControllerChange());
    globalThis.document?.addEventListener('visibilitychange', () => this.#onVisible());
    if (registration.installing) this.#watch(registration.installing);
    return this.#refresh();
  }

  /** Look for a newer version now (needs a connection). */
  async check() {
    if (!this.#registration) return this.state;
    this.#set({ status: 'checking' });
    let result = 'ok';
    try {
      await this.#registration.update();
    } catch {
      result = 'offline';
    }
    await this.#refresh();
    return this.#set({ lastCheck: { at: new Date(), result } });
  }

  /** Install the waiting version (or reload onto the installed one), then reload the page. */
  apply() {
    const { status } = this.state;
    if (status === 'reload') return globalThis.location?.reload();
    const waiting = this.#registration?.waiting;
    if (status !== 'available' || !waiting) return undefined;
    this.#applying = true;
    waiting.postMessage({ type: 'skipWaiting' });
    return undefined;
  }

  // ---- internals ----------------------------------------------------------

  #set(changes) {
    this.state = { ...this.state, ...changes };
    this.emit('change', this.state);
    return this.state;
  }

  #watch(worker) {
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' || worker.state === 'activated') this.#refresh();
    });
  }

  #onControllerChange() {
    // The first install claims the page quietly; only an update the user asked for reloads.
    if (this.#applying) globalThis.location?.reload();
    else this.#refresh();
  }

  #onVisible() {
    if (globalThis.document?.visibilityState !== 'visible') return;
    const last = this.state.lastCheck?.at;
    if (!last || Date.now() - last.getTime() > RECHECK_AFTER_MS) this.check();
  }

  /** Ask a worker which version it is (null if it does not answer). */
  #ask(worker) {
    if (!worker) return Promise.resolve(null);
    return new Promise((resolve) => {
      const channel = new MessageChannel();
      const timer = setTimeout(() => resolve(null), ASK_TIMEOUT_MS);
      channel.port1.onmessage = (event) => {
        clearTimeout(timer);
        resolve(event.data?.version ?? null);
      };
      worker.postMessage({ type: 'version' }, [channel.port2]);
    });
  }

  async #refresh() {
    const registration = this.#registration;
    const [active, waiting] = await Promise.all([
      this.#ask(registration?.active),
      this.#ask(registration?.waiting),
    ]);
    const { running } = this.state;
    return this.#set({ active, ...assessVersions({ running, active, waiting }) });
  }
}
