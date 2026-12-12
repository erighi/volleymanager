import { EventEmitter } from './EventEmitter.js';

/**
 * Persists a collection of entities (anything with `id`, `toJSON()` and a
 * static `Model.fromJSON()`). Emits `change` after every write, and when
 * another tab changes the same key (so scorer and coach tabs stay in sync).
 */
export class Repository extends EventEmitter {
  constructor({ store, key, Model }) {
    super();
    this.store = store;
    this.key = key;
    this.Model = Model;
  }

  #rows() {
    return this.store.read(this.key, []);
  }

  all() {
    return this.#rows().map((row) => this.Model.fromJSON(row));
  }

  get(id) {
    const row = this.#rows().find((r) => r.id === id);
    return row ? this.Model.fromJSON(row) : null;
  }

  save(entity) {
    entity.touch?.();
    const rows = this.#rows();
    const json = entity.toJSON();
    const index = rows.findIndex((r) => r.id === json.id);
    if (index < 0) rows.push(json);
    else rows[index] = json;
    this.store.write(this.key, rows);
    this.emit('change', { id: entity.id, external: false });
    return entity;
  }

  remove(id) {
    this.store.write(
      this.key,
      this.#rows().filter((r) => r.id !== id),
    );
    this.emit('change', { id, external: false });
  }

  /** Re-emit `change` when another tab writes our key. */
  listenToExternalChanges(target = globalThis.window) {
    target?.addEventListener('storage', (event) => {
      if (event.key === this.key) this.emit('change', { external: true });
    });
  }
}
