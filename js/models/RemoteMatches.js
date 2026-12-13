import { EventEmitter } from '../core/EventEmitter.js';
import { JsonStore, MemoryStorage } from '../core/Storage.js';
import { MatchLibrary } from './MatchLibrary.js';

/**
 * Matches the server keeps for an organizer and this device no longer holds (see Retention): the scorer can still look at
 * them, but only as a live read from the server. Everything lives in memory, in a separate library that is thrown away
 * when the app is closed or reloaded; nothing is written to the device's storage.
 */
const SCORER_META = { confirmEnd: true, confirmSets: true }; // replaying the official record needs the scorer's rules for closing sets

export class RemoteMatches extends EventEmitter {
  /**
   * @param {Backend} options.backend
   * @param {Retention} options.retention   knows which matches were removed from this device
   */
  constructor({ backend, retention }) {
    super();
    this.backend = backend;
    this.retention = retention;
    this.library = new MatchLibrary({ store: new JsonStore(new MemoryStorage()), roles: ['scorer'] });
    this.listed = [];
  }

  /** Look up the removed matches on the server: [{ id, title }]. Nothing is kept on the device. */
  async refresh() {
    const ids = this.retention.purgedIds();
    if (!this.backend.canSync || !ids.length) {
      this.listed = [];
    } else {
      const rows = await this.backend.matchInfos(ids);
      this.listed = rows.map((r) => ({ id: r.id, title: `${r.info?.home?.name ?? '?'} vs ${r.info?.away?.name ?? '?'}`, info: r.info }));
    }
    this.emit('change');
    return this.listed;
  }

  /** Read one match's official record from the server into memory. Returns its id, ready to open read-only. */
  async open(id) {
    const entry = this.listed.find((m) => m.id === id) ?? (await this.refresh().then((l) => l.find((m) => m.id === id)));
    if (!entry) throw new Error('This match is not available to you on the server.');
    const events = [];
    for (;;) {
      const rows = await this.backend.fetchEvents('official', { matchId: id, after: events.length ? this.#lastSeq : 0 });
      if (!rows.length) break;
      this.#lastSeq = rows.at(-1).seq;
      events.push(...rows.map((r) => r.event));
      if (rows.length < 1000) break;
    }
    this.library.writeInfo({ ...entry.info, id });
    this.library.writeRecord('scorer', id, { events, meta: SCORER_META });
    return id;
  }

  #lastSeq = 0;
}
