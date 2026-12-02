import { EventEmitter } from './EventEmitter.js';

/** The single player the scorer has tapped to be credited with the next point. */
export class Selection extends EventEmitter {
  #side = null;
  #playerId = null;

  is(side, playerId) {
    return this.#side === side && this.#playerId === playerId;
  }

  playerIdFor(side) {
    return this.#side === side ? this.#playerId : null;
  }

  toggle(side, playerId) {
    if (this.is(side, playerId)) return this.clear();
    this.#side = side;
    this.#playerId = playerId;
    return this.emit('change');
  }

  clear() {
    if (this.#side === null) return;
    this.#side = null;
    this.#playerId = null;
    this.emit('change');
  }
}
