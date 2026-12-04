import { uid } from '../core/uid.js';
import { DomainError } from './errors.js';
import { Player } from './Player.js';

export class Team {
  constructor({ id = uid(), name = 'Team', players = [], sourceId = null }) {
    this.id = id;
    this.sourceId = sourceId; // library team this match/tournament team was made from, if any
    this.name = String(name).trim() || 'Team';
    this.players = players.map((p) => (p instanceof Player ? p : new Player(p)));
  }

  player(id) {
    return this.players.find((p) => p.id === id) ?? null;
  }

  /** The first six players, in order, are positions 1..6 (1 = server). */
  defaultLineup() {
    if (this.players.length < 6) {
      throw new DomainError(`${this.name} needs at least 6 players`);
    }
    return this.players.slice(0, 6).map((p) => p.id);
  }

  get rosterText() {
    return this.players.map((p) => `${p.number} ${p.name}`.trim()).join('\n');
  }

  /** Parse lines like "12 Anna", "#7 - Bea" or just "9". */
  static parseRoster(text) {
    const entries = [];
    const seen = new Set();
    for (const raw of String(text).split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      const match = line.match(/^#?\s*(\d{1,3})\s*[-–:.,]?\s*(.*)$/);
      if (!match) throw new DomainError(`Cannot read roster line "${line}". Use "12 Name".`);
      const number = Number(match[1]);
      if (seen.has(number)) throw new DomainError(`Shirt number ${number} is used twice`);
      seen.add(number);
      entries.push({ number, name: match[2].trim() });
    }
    return entries;
  }

  /** Throws a DomainError unless `entries` ([{number, name}]) make a playable roster. */
  static checkRoster(entries) {
    if (entries.length < 6) throw new DomainError('A roster needs at least 6 players');
    const seen = new Set();
    for (const { number } of entries) {
      if (!Number.isInteger(number) || number < 0 || number > 99) {
        throw new DomainError('Shirt numbers must be whole numbers from 0 to 99');
      }
      if (seen.has(number)) throw new DomainError(`Shirt number ${number} is used twice`);
      seen.add(number);
    }
  }

  /** Independent copy (same ids). */
  copy() {
    return Team.fromJSON(JSON.parse(JSON.stringify(this.toJSON())));
  }

  /**
   * The team as it enters a match or tournament: a new team id, the same player
   * ids (so one player stays recognisable across matches) and `sourceId`
   * pointing back at this library team. From then on the match roster is its
   * own list: it can differ from the saved team without changing it.
   */
  snapshot() {
    return new Team({
      name: this.name,
      players: this.players.map((p) => p.toJSON()),
      sourceId: this.sourceId ?? this.id,
    });
  }

  /** Replace the roster, keeping ids for shirt numbers that already existed. */
  setRoster(entries) {
    const byNumber = new Map(this.players.map((p) => [p.number, p]));
    this.players = entries.map((e) => new Player({ id: byNumber.get(e.number)?.id, ...e }));
  }

  static fromRoster(name, rosterText) {
    const team = new Team({ name });
    team.setRoster(Team.parseRoster(rosterText));
    return team;
  }

  static withDefaultRoster(name, count = 12) {
    const players = Array.from({ length: count }, (_, i) => ({ number: i + 1 }));
    return new Team({ name, players });
  }

  toJSON() {
    const json = { id: this.id, name: this.name, players: this.players.map((p) => p.toJSON()) };
    if (this.sourceId) json.sourceId = this.sourceId;
    return json;
  }

  static fromJSON(json) {
    return new Team(json);
  }
}
