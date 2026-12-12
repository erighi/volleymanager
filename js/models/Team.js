import { uid } from '../core/uid.js';
import { GHOST_ID, LINEUP_PATTERNS, MAX_LIBEROS, MAX_PLAYERS, MAX_ROSTER, POSITIONS } from './constants.js';
import { DomainError } from './errors.js';
import { Player } from './Player.js';

/** The ghost of the 5 player rule, shaped like a Player so that a lineup can be read the usual way. */
export const GHOST = Object.freeze({ id: GHOST_ID, number: '–', name: 'Ghost', position: null, label: 'Ghost', isGhost: true });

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
    if (id === GHOST_ID) return GHOST; // the 5 player rule's ghost stands in a lineup like a player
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

  /** The first six players who are not liberos, in order, are positions 1..6 (1 = server). */
  defaultLineup() {
    const starters = this.players.filter((p) => p.position !== 'L');
    if (starters.length < 6) {
      throw new DomainError(`${this.name} needs at least 6 players besides the liberos`);
    }
    return starters.slice(0, 6).map((p) => p.id);
  }

  /**
   * A suggested starting six for a formation, from the players' positions. Roles are filled in
   * rotation order (see LINEUP_PATTERNS); when nobody of a role is left, someone else fills in and
   * `notes` says so. Returns null when the formation has no pattern (None). Liberos never start.
   */
  suggestLineup(formation) {
    const pattern = LINEUP_PATTERNS[formation];
    if (!pattern) return null;
    const pool = this.players.filter((p) => p.position !== 'L');
    if (pool.length < 6) return null;
    const used = new Set();
    const notes = [];
    const take = (role) => pool.find((p) => !used.has(p.id) && p.position === role) ?? null;
    // Fill the scarce roles first so a spare setter is not used as a hitter, then keep seat order.
    const order = pattern.map((role, seat) => ({ role, seat })).sort((a, b) => (a.role === 'S' ? -1 : 0) - (b.role === 'S' ? -1 : 0));
    const seats = new Array(6).fill(null);
    for (const { role, seat } of order) {
      const player = take(role);
      if (player) {
        used.add(player.id);
        seats[seat] = player;
      }
    }
    pattern.forEach((role, seat) => {
      if (seats[seat]) return;
      // Nobody of this role: prefer a player whose position is the closest cousin, else the next in the roster.
      const cousin = role === 'O' ? ['H'] : role === 'H' ? ['O'] : [];
      const player = cousin.map(take).find(Boolean) ?? pool.find((p) => !used.has(p.id));
      used.add(player.id);
      seats[seat] = player;
      notes.push(`No ${POSITIONS[role].toLowerCase()} left: ${player.label} fills in at position ${seat + 1}`);
    });
    return { lineup: seats.map((p) => p.id), notes };
  }

  /** A libero never starts: they only replace back-row players. */
  checkLineup(ids) {
    for (const id of ids) {
      const player = this.player(id);
      if (player?.position === 'L') throw new DomainError(`${player.label} is a libero and cannot be in the starting lineup`);
    }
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
    if (entries.length > MAX_ROSTER) {
      throw new DomainError(`A roster has at most ${MAX_PLAYERS} players plus ${MAX_LIBEROS} liberos (${MAX_ROSTER})`);
    }
    const seen = new Set();
    for (const { number } of entries) {
      if (!Number.isInteger(number) || number < 1 || number > 99) {
        throw new DomainError('Shirt numbers must be whole numbers from 1 to 99');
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
    const liberos = entries.filter((e) => e.position === 'L').length;
    if (liberos > MAX_LIBEROS) throw new DomainError(`A team can have at most ${MAX_LIBEROS} liberos`);
    if (entries.length - liberos > MAX_PLAYERS) {
      throw new DomainError(`A roster has at most ${MAX_PLAYERS} players plus ${MAX_LIBEROS} liberos`);
    }
    const captains = entries.filter((e) => e.captain);
    if (captains.length !== 1) throw new DomainError('Appoint one captain');
    if (captains[0].position === 'L') throw new DomainError('The libero cannot be the captain');
    if (entries.length - liberos < 6) throw new DomainError('A roster needs at least 6 players besides the liberos');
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
    const team = new Team({ name, players });
    team.captainId = team.players[0]?.id ?? null; // player 1 is the captain until the roster says otherwise
    return team;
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
