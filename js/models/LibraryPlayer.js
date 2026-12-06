import { uid } from '../core/uid.js';
import { POSITIONS } from './constants.js';
import { DomainError } from './errors.js';

const POSITION_LIST = /^[SOHML](?:[,/][SOHML])*$/;

/**
 * A person in the coach's player library. Players exist on their own: a team only
 * lists them (with a shirt number for that team), so one player can play for
 * several teams. A player can carry the positions they play (S, O, H, M, L: one or
 * several) and a default shirt number; both only pre-fill a team's roster.
 */
export class LibraryPlayer {
  constructor({ id = uid(), name, number = null, positions = [] }) {
    const label = String(name ?? '').trim();
    if (!label) throw new DomainError('Give the player a name');
    const shirt = number === null || number === undefined || number === '' ? null : Number(number);
    if (shirt !== null && (!Number.isInteger(shirt) || shirt < 1 || shirt > 99)) {
      throw new DomainError('Shirt numbers must be whole numbers from 1 to 99');
    }
    const unknown = positions.find((code) => !(code in POSITIONS));
    if (unknown) throw new DomainError(`Unknown position "${unknown}"`);
    this.id = id;
    this.name = label;
    this.number = shirt;
    this.positions = [...new Set(positions)];
  }

  toJSON() {
    return { id: this.id, name: this.name, number: this.number, positions: this.positions };
  }

  static fromJSON(json) {
    // A default number saved before shirts started at 1 (0) is simply dropped.
    return new LibraryPlayer({ ...json, number: json.number === 0 ? null : json.number });
  }

  /**
   * Read a pasted list, one player per line: "7 Anna Lopez S,O", "12 Bea M", "Cy" or "1 Dana L".
   * The shirt number (optional) comes first and the positions (optional, S O H M L) last.
   */
  static parseList(text) {
    const players = [];
    for (const raw of String(text ?? '').split('\n')) {
      const tokens = raw.trim().split(/\s+/).filter(Boolean);
      if (!tokens.length) continue;
      let number = null;
      let positions = [];
      if (/^#?\d{1,2}$/.test(tokens[0]) && tokens.length > 1) number = Number(tokens.shift().replace('#', ''));
      if (tokens.length > 1 && POSITION_LIST.test(tokens.at(-1))) positions = tokens.pop().split(/[,/]/);
      const name = tokens.join(' ');
      if (!name) throw new DomainError(`Cannot read "${raw.trim()}". Use "7 Anna Lopez S,O".`);
      players.push({ name, number, positions });
    }
    return players;
  }
}
