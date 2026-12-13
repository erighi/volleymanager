import { VERSION } from '../version.js';
import { Match } from './Match.js';

export const BACKUP_FORMAT = 'volley-keeper-backup';
export const BACKUP_SCHEMA = 1;

/**
 * Backup and recovery as plain JSON files, one per role, because each role keeps different data:
 *
 *   scorer  the official records of the matches, plus the matches' shared info, tournaments and rulesets
 *   coach   the scouting records, plus shared info, tournaments, rulesets, and the player and team libraries
 *
 * A match is stored as its shared info plus the role's append-only event list. State and stats are
 * never stored: importing a file and opening the match replays the events and rebuilds everything.
 * Work on the raw store (not the libraries) so it can run before the app has loaded them.
 */
const SCOPES = {
  scorer: [],
  coach: ['players', 'teams'],
};
const SHARED = ['tournaments', 'rulesets'];
const KEY = (name) => `vk.${name}`;
const RECORDS = (role) => `vk.records.${role}`;

const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

export class Backup {
  static roles() {
    return Object.keys(SCOPES);
  }

  static supports(role) {
    return role in SCOPES;
  }

  /** The backup of one role; with `matchId`, of that single match (plus its tournament). */
  static create(store, role, { matchId = null, now = new Date(), exclude = {} } = {}) {
    if (!Backup.supports(role)) throw new RangeError(`No backup for role ${role}`);
    // Items that belong to someone else's organizer (assigned to you, or watched) are never part of a backup.
    const withheldMatches = new Set(exclude.matches ?? []);
    const withheldTournaments = new Set(exclude.tournaments ?? []);
    if (matchId && withheldMatches.has(matchId)) throw new RangeError('This match belongs to its organizer and cannot be exported from this device');
    let infos = store.read(KEY('matches'), []).filter((i) => !withheldMatches.has(i.id) && !withheldTournaments.has(i.tournamentId));
    let records = store.read(RECORDS(role), {});
    const data = { matches: infos, records };
    if (matchId) {
      infos = infos.filter((i) => i.id === matchId);
      if (!infos.length) throw new RangeError('Match not found');
      records = matchId in records ? { [matchId]: records[matchId] } : {};
      data.matches = infos;
      data.records = records;
      const tournamentId = infos[0].tournamentId;
      data.tournaments = store.read(KEY('tournaments'), []).filter((t) => t.id === tournamentId && !withheldTournaments.has(t.id));
    } else {
      data.records = Object.fromEntries(Object.entries(records).filter(([id]) => infos.some((i) => i.id === id)));
      for (const name of [...SHARED, ...SCOPES[role]]) data[name] = store.read(KEY(name), []);
      if (data.tournaments) data.tournaments = data.tournaments.filter((t) => !withheldTournaments.has(t.id));
    }
    return {
      format: BACKUP_FORMAT,
      schema: BACKUP_SCHEMA,
      app: VERSION,
      role,
      scope: matchId ? 'match' : 'all',
      exportedAt: now.toISOString(),
      data,
    };
  }

  /** A file name such as volley-keeper-scorer-2026-12-10.json. */
  static fileName(backup) {
    const day = backup.exportedAt.slice(0, 10);
    return `volley-keeper-${backup.role}${backup.scope === 'match' ? '-match' : ''}-${day}.json`;
  }

  /**
   * Check a parsed file against the role that is importing it.
   * @returns {{ ok: boolean, error?: string, counts?: object, replaces?: number }}
   */
  static inspect(store, json, role) {
    if (!isObject(json) || json.format !== BACKUP_FORMAT) return { ok: false, error: 'This is not a Volley Keeper backup file.' };
    if (!Number.isInteger(json.schema) || json.schema > BACKUP_SCHEMA) return { ok: false, error: `This backup was made by a newer version of the app (${json.app ?? '?'}). Update the app first.` };
    if (!Backup.supports(json.role)) return { ok: false, error: 'This backup has an unknown role.' };
    if (json.role !== role) return { ok: false, error: `This is a ${json.role} backup. Open the ${json.role[0].toUpperCase()}${json.role.slice(1)} role to import it.` };
    const data = json.data;
    if (!isObject(data) || !Array.isArray(data.matches) || !isObject(data.records)) return { ok: false, error: 'The backup is damaged: matches are missing.' };

    for (const [i, info] of data.matches.entries()) {
      if (!isObject(info) || typeof info.id !== 'string' || !isObject(info.config) || !isObject(info.home) || !isObject(info.away)) {
        return { ok: false, error: `The backup is damaged: match ${i + 1} is incomplete.` };
      }
      const record = data.records[info.id] ?? null;
      if (record && !Array.isArray(record.events)) return { ok: false, error: `The backup is damaged: match ${i + 1} has no event list.` };
      try {
        Match.fromParts(info, record, role).state; // replays the events: must not throw
      } catch (error) {
        return { ok: false, error: `Match ${i + 1} (${info.home?.name} vs ${info.away?.name}) cannot be replayed: ${error.message}` };
      }
    }
    const rowArrays = [...SHARED, ...SCOPES[json.role]];
    for (const name of rowArrays) {
      if (data[name] !== undefined && (!Array.isArray(data[name]) || data[name].some((row) => !isObject(row) || typeof row.id !== 'string'))) {
        return { ok: false, error: `The backup is damaged: ${name} are unreadable.` };
      }
    }

    const have = new Set(store.read(KEY('matches'), []).map((i) => i.id));
    const counts = { matches: data.matches.length, events: Object.values(data.records).reduce((n, r) => n + (r.events?.length ?? 0), 0) };
    for (const name of rowArrays) counts[name] = data[name]?.length ?? 0;
    return { ok: true, counts, replaces: data.matches.filter((i) => have.has(i.id)).length, scope: json.scope, exportedAt: json.exportedAt };
  }

  /**
   * Merge a checked backup into the store: rows with the same id are replaced, everything else
   * on the device is kept. Returns the inspection counts. Throws when the file does not pass `inspect`.
   */
  static restore(store, json, role) {
    const report = Backup.inspect(store, json, role);
    if (!report.ok) throw new Error(report.error);
    const { data } = json;
    const merge = (key, incoming) => {
      const rows = store.read(key, []);
      for (const row of incoming) {
        const at = rows.findIndex((r) => r.id === row.id);
        if (at < 0) rows.push(row);
        else rows[at] = row;
      }
      store.write(key, rows);
    };
    merge(KEY('matches'), data.matches);
    store.write(RECORDS(role), { ...store.read(RECORDS(role), {}), ...data.records });
    for (const name of [...SHARED, ...SCOPES[role]]) if (data[name]?.length) merge(KEY(name), data[name]);
    return report;
  }
}
