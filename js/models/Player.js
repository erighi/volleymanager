import { uid } from '../core/uid.js';

export class Player {
  constructor({ id = uid(), number, name = '' }) {
    this.id = id;
    this.number = Number(number);
    this.name = String(name).trim();
  }

  get label() {
    return this.name ? `#${this.number} ${this.name}` : `#${this.number}`;
  }

  toJSON() {
    return { id: this.id, number: this.number, name: this.name };
  }

  static fromJSON(json) {
    return new Player(json);
  }
}
