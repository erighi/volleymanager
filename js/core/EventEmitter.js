/** Minimal typed pub/sub. `on()` returns an unsubscribe function. */
export class EventEmitter {
  #handlers = new Map();

  on(type, handler) {
    if (!this.#handlers.has(type)) this.#handlers.set(type, new Set());
    this.#handlers.get(type).add(handler);
    return () => this.off(type, handler);
  }

  off(type, handler) {
    this.#handlers.get(type)?.delete(handler);
  }

  emit(type, payload) {
    this.#handlers.get(type)?.forEach((handler) => handler(payload));
  }
}
