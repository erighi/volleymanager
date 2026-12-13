import { EventEmitter } from './EventEmitter.js';

export const THEMES = Object.freeze([
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Bright' },
  { id: 'dark', label: 'Dark' },
]);

export const VIEW_TYPES = Object.freeze([
  { id: 'standard', label: 'Standard' },
  { id: 'compact', label: 'Compact' },
]);

const DEFAULTS = { theme: 'system', viewType: 'standard', showNames: false };
const valid = (list, id, fallback) => (list.some((item) => item.id === id) ? id : fallback);

/**
 * User preferences shared by both roles. `set()` saves, applies to the page
 * (data-theme / data-view on <html>) and emits `change`.
 * index.html applies the saved values before first paint to avoid a flash.
 */
export class Settings extends EventEmitter {
  #values;

  constructor(store, key = 'vk.settings') {
    super();
    this.store = store;
    this.key = key;
    const saved = store.read(key, {}) ?? {};
    this.#values = {
      theme: valid(THEMES, saved.theme, DEFAULTS.theme),
      viewType: valid(VIEW_TYPES, saved.viewType, DEFAULTS.viewType),
      showNames: saved.showNames === true,
    };
  }

  get theme() {
    return this.#values.theme;
  }

  get viewType() {
    return this.#values.viewType;
  }

  /** Player names on the court pie. Off by default: the shirt number is what the scorer and the coach read. */
  get showNames() {
    return this.#values.showNames;
  }

  set(changes) {
    this.#values = {
      theme: valid(THEMES, changes.theme ?? this.theme, this.theme),
      viewType: valid(VIEW_TYPES, changes.viewType ?? this.viewType, this.viewType),
      showNames: typeof changes.showNames === 'boolean' ? changes.showNames : this.showNames,
    };
    this.store.write(this.key, this.#values);
    this.apply();
    this.emit('change', { ...this.#values });
  }

  apply(root = globalThis.document?.documentElement) {
    if (!root) return;
    if (this.theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = this.theme;
    root.dataset.view = this.viewType;
    root.dataset.names = this.showNames ? 'on' : 'off';

    // Keep the browser / installed-app chrome in step with the page background.
    const doc = globalThis.document;
    const meta = doc?.querySelector('meta[name="theme-color"]');
    if (meta && doc.body) meta.content = getComputedStyle(doc.body).backgroundColor;
  }
}
