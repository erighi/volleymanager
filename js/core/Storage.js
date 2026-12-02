/** In-memory stand-in for localStorage (tests, private mode fallbacks). */
export class MemoryStorage {
  #map = new Map();

  getItem(key) {
    return this.#map.has(key) ? this.#map.get(key) : null;
  }

  setItem(key, value) {
    this.#map.set(key, String(value));
  }

  removeItem(key) {
    this.#map.delete(key);
  }
}

function defaultStorage() {
  try {
    return globalThis.localStorage ?? new MemoryStorage();
  } catch {
    return new MemoryStorage();
  }
}

/** JSON read/write on top of any Storage-like object. */
export class JsonStore {
  constructor(storage = defaultStorage()) {
    this.storage = storage;
  }

  read(key, fallback = null) {
    try {
      const raw = this.storage.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  write(key, value) {
    this.storage.setItem(key, JSON.stringify(value));
  }
}
