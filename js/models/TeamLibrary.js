import { EventEmitter } from '../core/EventEmitter.js';
import { Repository } from '../core/Repository.js';
import { DomainError } from './errors.js';
import { Team } from './Team.js';

/** What a library team stores: its name and who plays for it, as references to the player library. */
class SavedTeam {
  constructor({ id, name, roster = [], captainId = null }) {
    this.id = id;
    this.name = name;
    this.captainId = captainId;
    this.roster = roster.map((r) => ({ playerId: r.playerId, number: Number(r.number), position: r.position ?? null }));
  }
  toJSON() {
    return { id: this.id, name: this.name, roster: this.roster, captainId: this.captainId };
  }
  static fromJSON(json) {
    return new SavedTeam(json);
  }
}

/**
 * The coach's teams (`vk.teams`). A team lists players from the player library with a
 * shirt number each, so a player can be in several teams. Reading a team gives a Team
 * with the players' current names, so renaming a player updates every team they are in.
 * Matches and tournaments copy a team when they are created (Team.snapshot) and never change.
 */
export class TeamLibrary extends EventEmitter {
  #rows;

  constructor({ store, players }) {
    super();
    this.store = store;
    this.players = players;
    this.#rows = new Repository({ store, key: 'vk.teams', Model: SavedTeam });
    this.#migrate();
    // A change to either collection can change how a team reads.
    this.#rows.on('change', (e) => this.emit('change', e));
    this.players.on('change', (e) => this.emit('change', e));
  }

  /** Teams saved before the player library held their players inline: move those players into the library. */
  #migrate() {
    const raw = this.store.read('vk.teams', []);
    if (!raw.some((row) => Array.isArray(row.players))) return;
    const rows = raw.map((row) => {
      if (!Array.isArray(row.players)) return row;
      for (const p of row.players) this.players.ensure(p.id, p.name || `${row.name} #${p.number}`);
      return { id: row.id, name: row.name, roster: row.players.map((p) => ({ playerId: p.id, number: p.number, position: p.position ?? null })) };
    });
    this.store.write('vk.teams', rows);
  }

  #resolve(saved) {
    const known = new Map(this.players.all().map((p) => [p.id, p]));
    return new Team({
      id: saved.id,
      name: saved.name,
      players: saved.roster
        .filter((r) => known.has(r.playerId))
        .map((r) => ({ id: r.playerId, number: r.number, name: known.get(r.playerId).name, position: r.position })),
      captainId: saved.captainId,
    });
  }

  all() {
    return this.#rows.all().map((saved) => this.#resolve(saved));
  }

  get(id) {
    const saved = this.#rows.get(id);
    return saved ? this.#resolve(saved) : null;
  }

  /** Save a team. Players it lists that are not in the library yet are added to it. */
  save(team) {
    const seen = new Set();
    for (const p of team.players) {
      if (seen.has(p.id)) throw new DomainError(`${p.name || `#${p.number}`} is listed twice in ${team.name}`);
      seen.add(p.id);
    }
    for (const p of team.players) this.players.ensure(p.id, p.name || `${team.name} #${p.number}`);
    this.#rows.save(
      new SavedTeam({
        id: team.id,
        name: team.name,
        captainId: team.captainId,
        roster: team.players.map((p) => ({ playerId: p.id, number: p.number, position: p.position })),
      }),
    );
    return team;
  }

  remove(id) {
    this.#rows.remove(id);
  }

  /** The teams a player plays for. */
  teamsOf(playerId) {
    return this.all().filter((team) => team.player(playerId));
  }

  /** Delete a player from the library and from every team's roster. Matches already created keep their copy. */
  removePlayer(playerId) {
    for (const saved of this.#rows.all()) {
      if (saved.roster.some((r) => r.playerId === playerId)) {
        saved.roster = saved.roster.filter((r) => r.playerId !== playerId);
        if (saved.captainId === playerId) saved.captainId = null;
        this.#rows.save(saved);
      }
    }
    this.players.remove(playerId);
  }

  listenToExternalChanges(target) {
    this.#rows.listenToExternalChanges(target);
    this.players.listenToExternalChanges(target);
  }
}
