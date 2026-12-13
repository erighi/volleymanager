import { EventEmitter } from '../core/EventEmitter.js';

/**
 * Which matches and tournaments on this device are linked to the online service, as opposed to local ones, and where
 * each one belongs. A local item is the device's own and is never touched by sync. An item becomes online when you
 * publish it, when an organizer assigns it to you, or when you join it through a spectator link.
 *
 *   vk.online = { matches: { <id>: { as, club, from, at } }, tournaments: { ... } }
 *   as    'owner'      you created and published it
 *         'assigned'   someone else's, given to you to score or coach
 *         'spectator'  watched by link
 *   club  for 'owner': the club or association it was published under, or null for personal
 *   from  for 'assigned': the club it belongs to, when it has one
 *
 * Personal and club items are different things and are never mixed: a personal item stays personal, and each club
 * is its own group. The scope is chosen when publishing and does not change afterwards.
 */
const RANK = { spectator: 1, assigned: 2, owner: 3 };

export class OnlineIndex extends EventEmitter {
  constructor({ store, key = 'vk.online', now = () => Date.now() }) {
    super();
    this.store = store;
    this.key = key;
    this.now = now;
  }

  #read() {
    return { matches: {}, tournaments: {}, ...this.store.read(this.key, {}) };
  }

  /**
   * kind: 'match' | 'tournament'. `info` is { as, club?, from? } (or just `as`). A stronger relation is never replaced by a
   * weaker one; an owner's scope can only be set once.
   */
  mark(kind, id, info = 'assigned') {
    const next = typeof info === 'string' ? { as: info } : { ...info };
    const all = this.#read();
    const bucket = (all[`${kind}s`] ??= {});
    const current = bucket[id];
    if (current) {
      const stronger = (RANK[next.as] ?? 0) > (RANK[current.as] ?? 0);
      const sameOwnerChange = next.as === current.as && next.as !== 'owner' && (next.from ?? null) !== (current.from ?? null);
      if (!stronger && !sameOwnerChange) return false;
    }
    bucket[id] = { as: next.as, club: next.as === 'owner' ? next.club ?? null : null, from: next.as === 'assigned' ? next.from ?? null : null, at: this.now() };
    this.store.write(this.key, all);
    this.emit('change', { kind, id });
    return true;
  }

  has(kind, id) {
    return Boolean(this.#read()[`${kind}s`]?.[id]);
  }

  /** { as, club, from } or null. */
  get(kind, id) {
    return this.#read()[`${kind}s`]?.[id] ?? null;
  }

  as(kind, id) {
    return this.get(kind, id)?.as ?? null;
  }

  /** The club an owned item was published under (null: personal). Only meaningful for items you own. */
  clubOf(kind, id) {
    const entry = this.get(kind, id);
    return entry?.as === 'owner' ? entry.club : null;
  }

  /** Back to local: the item stays on the device, it is no longer treated as online. */
  forget(kind, id) {
    const all = this.#read();
    if (!all[`${kind}s`]?.[id]) return;
    delete all[`${kind}s`][id];
    this.store.write(this.key, all);
    this.emit('change', { kind, id });
  }

  /**
   * True for what belongs to someone else's organizer account: items assigned to you and matches you only watch. They are
   * shown and used here, but never exported, backed up or kept after the assignment ends.
   */
  restricted(kind, id) {
    const as = this.as(kind, id);
    return as === 'assigned' || as === 'spectator';
  }

  restrictedIds(kind) {
    return Object.keys(this.#read()[`${kind}s`] ?? {}).filter((id) => this.restricted(kind, id));
  }

  /** Split a list of items (anything with an `id`) into { local, online }. */
  split(kind, items) {
    const online = [];
    const local = [];
    for (const item of items) (this.has(kind, item.id) ? online : local).push(item);
    return { local, online };
  }

  /**
   * The online items as separate groups that are never merged: Personal, then one group per club of yours, then what was
   * assigned to you, then what you watch. Empty groups are left out. [{ key, title, items }]
   */
  groups(kind, items) {
    const byKey = new Map();
    const add = (key, title, item) => (byKey.get(key) ?? byKey.set(key, { key, title, items: [] }).get(key)).items.push(item);
    for (const item of items) {
      const entry = this.get(kind, item.id);
      if (!entry) continue;
      if (entry.as === 'owner') entry.club ? add(`club:${entry.club}`, `Club · ${entry.club}`, item) : add('personal', 'Personal', item);
      else if (entry.as === 'assigned') add('assigned', 'Assigned to you', item);
      else add('spectator', 'Watching', item);
    }
    const rank = (g) => (g.key === 'personal' ? 0 : g.key.startsWith('club:') ? 1 : g.key === 'assigned' ? 2 : 3);
    return [...byKey.values()].sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));
  }
}

/** Short chip for an online card. */
export function originLabel(entry) {
  if (!entry) return 'Online';
  if (entry.as === 'owner') return entry.club ? `Club · ${entry.club}` : 'Personal';
  if (entry.as === 'assigned') return entry.from ? `Assigned · ${entry.from}` : 'Assigned to you';
  return 'Watching';
}
