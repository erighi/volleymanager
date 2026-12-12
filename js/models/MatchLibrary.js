import { EventEmitter } from '../core/EventEmitter.js';
import { Match } from './Match.js';

/**
 * Where matches live. Each match is stored as:
 *
 *   vk.matches            shared info for every match (teams, rules, first serve, links)
 *   vk.records.<role>     { [matchId]: { events, meta } } one private record per role
 *
 * `forRole(role)` gives a view where `get(id)` returns a Match built from the
 * shared info plus THAT role's record only. The scorer's points and the
 * coach's scouting therefore never touch each other. When a live connection
 * arrives, syncing means exchanging these two kinds of data.
 */
export class MatchLibrary extends EventEmitter {
  #views = new Map();

  constructor({ store, roles, infoKey = 'vk.matches', legacyRole = roles[0] }) {
    super();
    this.store = store;
    this.roles = roles;
    this.infoKey = infoKey;
    this.#migrateLegacy(legacyRole);
  }

  recordKey(role) {
    return `vk.records.${role}`;
  }

  infos() {
    return this.store.read(this.infoKey, []);
  }

  info(id) {
    return this.infos().find((i) => i.id === id) ?? null;
  }

  readRecord(role, id) {
    return this.store.read(this.recordKey(role), {})[id] ?? null;
  }

  writeInfo(info) {
    info = { ...info, updatedAt: Date.now() }; // which copy is newer, when syncing a schedule with Drive
    const infos = this.infos();
    const index = infos.findIndex((i) => i.id === info.id);
    if (index < 0) infos.push(info);
    else infos[index] = info;
    this.store.write(this.infoKey, infos);
    this.emit('change', { info: true, id: info.id });
  }

  writeRecord(role, id, record) {
    const records = this.store.read(this.recordKey(role), {});
    records[id] = record;
    this.store.write(this.recordKey(role), records);
    this.emit('change', { role, id });
  }

  /** Delete a match everywhere: its shared info and every role's record. */
  remove(id) {
    this.store.write(
      this.infoKey,
      this.infos().filter((i) => i.id !== id),
    );
    for (const role of this.roles) {
      const records = this.store.read(this.recordKey(role), {});
      delete records[id];
      this.store.write(this.recordKey(role), records);
    }
    this.emit('change', { info: true, id });
  }

  forRole(role) {
    const id = typeof role === 'string' ? role : role.id;
    if (!this.#views.has(id)) this.#views.set(id, new RoleMatches(this, id));
    return this.#views.get(id);
  }

  listenToExternalChanges(target = globalThis.window) {
    const keys = new Set([this.infoKey, ...this.roles.map((r) => this.recordKey(r))]);
    target?.addEventListener('storage', (event) => {
      if (keys.has(event.key)) this.emit('change', { external: true });
    });
  }

  /** Earlier versions stored full matches (with events) under vk.matches: split them. */
  #migrateLegacy(role) {
    const infos = this.infos();
    if (!infos.some((i) => Array.isArray(i.events))) return;
    const records = this.store.read(this.recordKey(role), {});
    const clean = infos.map(({ events, meta, role: _r, ...info }) => {
      if (events) records[info.id] ??= { events, meta: meta ?? {} };
      return info;
    });
    this.store.write(this.recordKey(role), records);
    this.store.write(this.infoKey, clean);
  }
}

/** One role's window onto the library. Same shape the views and controller already use. */
export class RoleMatches extends EventEmitter {
  constructor(library, roleId) {
    super();
    this.library = library;
    this.roleId = roleId;
    library.on('change', (event) => {
      if (event.info || event.external || event.role === roleId) this.emit('change', event);
    });
  }

  all() {
    return this.library.infos().map((info) => this.#build(info));
  }

  get(id) {
    const info = this.library.info(id);
    return info ? this.#build(info) : null;
  }

  /** Save a brand new match: its shared info and this role's first record. */
  create(match) {
    this.library.writeInfo(match.infoJSON());
    this.save(match);
  }

  /** Save the shared info again (e.g. after the date, venue or referee changed). */
  saveInfo(match) {
    this.library.writeInfo(match.infoJSON());
  }

  /** Save this role's record only. */
  save(match) {
    this.library.writeRecord(this.roleId, match.id, match.recordJSON());
    return match;
  }

  remove(id) {
    this.library.remove(id);
  }

  #build(info) {
    return Match.fromParts(info, this.library.readRecord(this.roleId, info.id), this.roleId);
  }
}
