import { uid } from '../core/uid.js';
import { MAX_LIBEROS, POSITIONS } from './constants.js';
import { DomainError } from './errors.js';
import { Player } from './Player.js';

export class Team {
  constructor({ id = uid(), name = 'Team', players = [], sourceId = null, captainId = null }) {
    this.id = id;
    this.sourceId = sourceId; // library team this match/tournament team was made from, if any
    this.name = String(name).trim() || 'Team';
    this.players = players.map((p) => (p instanceof Player ? p : new Player(p)));
    this.captainId = this.players.some((p) => p.id === captainId) ? captainId : null; // the team captain, if appointed
  }

  get captain() {
    return this.player(this.captainId);
  }

  player(id) {
    return this.players.find((p) => p.id === id) ?? null;
  }

  /** "L" for a libero, "C" for the captain, both when needed: the marks on a score sheet. Empty for everyone else. */
  marks(player) {
    return [player.position === 'L' ? 'L' : null, this.captainId === player.id ? 'C' : null].filter(Boolean).join(' ');
  }

  /** "#4 Ana · S · Captain": a player as the coach reads a roster. */
  describe(player) {
    return [player.label, player.position, this.captainId === player.id ? 'Captain' : null].filter(Boolean).join(' · ');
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

  /**
   * What a coach must set on a roster: every player has a position (S, O, H, M, L), at most two
   * are liberos, and exactly one is appointed captain (not a libero). `entries` are
   * [{ position, captain }] (the same list that passed checkRoster).
   */
  static checkCoachRoster(entries) {
    for (const e of entries) {
      if (!(e.position in POSITIONS)) {
        throw new DomainError(`Choose a position for ${e.name || `#${e.number}`}`);
      }
    }
    Team.#checkLiberosAndCaptain(entries);
  }

  /**
   * What the scorer enters per player: name, shirt number, libero or not, and one captain
   * (not a libero). Entries are [{ position: 'L' | null, captain }].
   */
  static checkMatchRoster(entries) {
    Team.#checkLiberosAndCaptain(entries);
  }

  static #checkLiberosAndCaptain(entries) {
    if (entries.filter((e) => e.position === 'L').length > MAX_LIBEROS) {
      throw new DomainError(`A team can have at most ${MAX_LIBEROS} liberos`);
    }
    const captains = entries.filter((e) => e.captain);
    if (captains.length !== 1) throw new DomainError('Appoint one captain');
    if (captains[0].position === 'L') throw new DomainError('The libero cannot be the captain');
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
      captainId: this.captainId,
    });
  }

  /**
   * Replace the roster, keeping the id, position and captaincy of shirt numbers that already existed.
   * An entry may carry `position` and `captain`; without them the earlier values stay.
   */
  setRoster(entries) {
    const byNumber = new Map(this.players.map((p) => [p.number, p]));
    const captainNumber = this.captain?.number;
    this.players = entries.map((e) => {
      const old = byNumber.get(e.number);
      return new Player({ id: old?.id, number: e.number, name: e.name, position: e.position ?? old?.position });
    });
    const named = this.players.find((p, i) => entries[i].captain);
    this.captainId = (named ?? this.players.find((p) => p.number === captainNumber))?.id ?? null;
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
    if (this.captainId) json.captainId = this.captainId;
    return json;
  }

  static fromJSON(json) {
    return new Team(json);
  }
}
