import { uid } from '../core/uid.js';
import { POSITIONS } from './constants.js';
import { DomainError } from './errors.js';

export class Player {
  /** `position` is a key of POSITIONS (S, O, H, M, L) or null while the coach has not set it. */
  constructor({ id = uid(), number, name = '', position = null }) {
    if (position && !(position in POSITIONS)) throw new DomainError(`Unknown position "${position}"`);
    this.id = id;
    this.number = Number(number);
    this.name = String(name).trim();
    this.position = position || null;
  }

  get label() {
    return this.name ? `#${this.number} ${this.name}` : `#${this.number}`;
  }

  toJSON() {
    const json = { id: this.id, number: this.number, name: this.name };
    if (this.position) json.position = this.position;
    return json;
  }

  static fromJSON(json) {
    return new Player(json);
  }
}
