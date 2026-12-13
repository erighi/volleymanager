import { DomainError } from './errors.js';

/**
 * A scorer who is assigned a match by an organizer holds the organizer's data, not their own. The device needs it while
 * the match is played (offline included); once the match has ended and the server has acknowledged every event, the
 * local copy is removed. Personal matches (a scorer using the app on their own) are never touched, and neither is
 * anything a coach or scout holds: that is their own data.
 *
 * A match is removed when ALL of these hold:
 *   - it is marked as assigned to this user (not published by them)
 *   - this device uploaded its events, and nothing is waiting, refused or blocked
 *   - the match has ended and `graceMs` has passed since its last event (time to look at the result)
 *   - no screen has it open
 * What goes: the shared info, every role's record of it on this device, its sync state and its online label.
 */
export const GRACE_MS = 60 * 60 * 1000;
const PURGED = 'vk.purged';

export class Retention {
  constructor({ store, matches, online, eventSync, now = () => Date.now(), graceMs = GRACE_MS, isOpen = () => false }) {
    this.store = store;
    this.matches = matches;
    this.online = online;
    this.eventSync = eventSync;
    this.now = now;
    this.graceMs = graceMs;
    this.isOpen = isOpen;
  }

  /** The device holds this match for an organizer and has nothing left to send for it. */
  canRemove(id) {
    if (this.online.as('match', id) !== 'assigned') return false;
    const state = this.eventSync.state('scorer', id);
    if (!state.uploaded) return false;
    const s = this.eventSync.status('scorer', id);
    return s.pending === 0 && s.rejected.length === 0 && !s.blocked;
  }

  #ended(id) {
    const events = this.matches.readRecord('scorer', id)?.events ?? [];
    const last = events.reduce((t, e) => Math.max(t, e.t ?? 0), 0);
    return { ended: events.some((e) => e.type === 'endMatch'), last };
  }

  /** Remove now (the scorer asked to). Refuses while anything is unsent. */
  remove(id) {
    if (!this.canRemove(id)) throw new DomainError('This match still has events that are not on the server, or it is not an organizer match. It stays until they are sent.');
    this.#purge(id);
  }

  /** Remove every assigned match that is finished, uploaded and past the grace period. Returns the ids removed. */
  sweep() {
    const removed = [];
    for (const info of this.matches.infos()) {
      if (!this.canRemove(info.id) || this.isOpen(info.id)) continue;
      const { ended, last } = this.#ended(info.id);
      if (ended && this.now() - last >= this.graceMs) {
        this.#purge(info.id);
        removed.push(info.id);
      }
    }
    return removed;
  }

  /**
   * Matches removed from this device are remembered by id only, so the next schedule sync does not bring them back.
   * (An id says nothing about the people in the match.)
   */
  purgedIds() {
    return Object.keys(this.store.read(PURGED, {}));
  }

  isPurged(kind, id) {
    return kind === 'match' && id in this.store.read(PURGED, {});
  }

  #purge(id) {
    this.store.write(PURGED, { ...this.store.read(PURGED, {}), [id]: this.now() });
    this.matches.remove(id);
    this.eventSync.forget(id);
    this.online.forget('match', id);
  }
}
