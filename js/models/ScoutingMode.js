import { JsonStore } from '../core/Storage.js';
import { SCOUTING_MODES } from './constants.js';

const KEY = 'vk.scouting';

/** The coach's chosen scouting detail (basic, serve flow, full). Kept on the device, not in the match. */
export class ScoutingMode {
  constructor(store = new JsonStore()) {
    this.store = store;
  }

  get id() {
    const saved = this.store.read(KEY, null);
    return SCOUTING_MODES.some((m) => m.id === saved) ? saved : 'basic';
  }

  set id(value) {
    if (!SCOUTING_MODES.some((m) => m.id === value)) throw new Error(`Unknown scouting mode "${value}"`);
    this.store.write(KEY, value);
  }

  get scoutsServe() {
    return this.id !== 'basic';
  }

  get scoutsRally() {
    return this.id === 'full';
  }
}
