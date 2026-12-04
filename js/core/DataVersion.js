import { VERSION } from '../version.js';
import { compareVersions, isValidVersion } from './semver.js';

/**
 * Remembers which app version last wrote this device's data (`vk.version`), so a
 * device whose data came from a *newer* version than the one now running (an old
 * cached copy, a rollback) can warn before an older app misreads it.
 *
 * relation: 'first' (nothing stored) | 'same' | 'upgraded' | 'downgraded'.
 * The stored version only ever moves forward.
 */
export class DataVersion {
  constructor(store, running = VERSION, key = 'vk.version') {
    this.store = store;
    this.running = running;
    this.key = key;
    this.previous = null;
    this.relation = 'first';
  }

  check() {
    const saved = this.store.read(this.key, null);
    this.previous = isValidVersion(saved) ? saved : null;
    if (!this.previous) this.relation = 'first';
    else {
      const order = compareVersions(this.previous, this.running);
      this.relation = order === 0 ? 'same' : order < 0 ? 'upgraded' : 'downgraded';
    }
    if (this.relation !== 'downgraded' && this.relation !== 'same') this.store.write(this.key, this.running);
    return this.relation;
  }

  /** True when the saved data comes from a newer app than this one. */
  get isNewerThanApp() {
    return this.relation === 'downgraded';
  }
}
