import { uid } from '../core/uid.js';
import { DomainError } from './errors.js';

/**
 * A person in the coach's player library. Players exist on their own: a team only
 * lists them (with a shirt number for that team), so one player can play for
 * several teams, wearing a different number in each.
 */
export class LibraryPlayer {
  constructor({ id = uid(), name }) {
    const label = String(name ?? '').trim();
    if (!label) throw new DomainError('Give the player a name');
    this.id = id;
    this.name = label;
  }

  toJSON() {
    return { id: this.id, name: this.name };
  }

  static fromJSON(json) {
    return new LibraryPlayer(json);
  }
}
