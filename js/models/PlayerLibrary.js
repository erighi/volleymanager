import { Repository } from '../core/Repository.js';
import { DomainError } from './errors.js';
import { LibraryPlayer } from './LibraryPlayer.js';

/** The coach's players, independent of any team (`vk.players`). Names are unique so pickers stay readable. */
export class PlayerLibrary extends Repository {
  constructor({ store }) {
    super({ store, key: 'vk.players', Model: LibraryPlayer });
  }

  /** All players, A to Z. */
  sorted() {
    return this.all().sort((a, b) => a.name.localeCompare(b.name));
  }

  #assertFree(name, exceptId = null) {
    const clash = this.all().find((p) => p.id !== exceptId && p.name.toLowerCase() === name.trim().toLowerCase());
    if (clash) throw new DomainError(`You already have a player called "${clash.name}". Add a middle initial to tell them apart.`);
  }

  add(name, { number = null, positions = [], id } = {}) {
    const player = new LibraryPlayer({ id, name, number, positions });
    this.#assertFree(player.name);
    return this.save(player);
  }

  /** Change a player's default shirt number and/or positions (null / [] clear them). */
  setDefaults(id, { number, positions }) {
    const player = this.get(id);
    if (!player) throw new DomainError('Player not found');
    return this.save(
      new LibraryPlayer({
        id,
        name: player.name,
        number: number === undefined ? player.number : number,
        positions: positions ?? player.positions,
      }),
    );
  }

  rename(id, name) {
    const player = this.get(id);
    if (!player) throw new DomainError('Player not found');
    const next = new LibraryPlayer({ id, name, number: player.number, positions: player.positions });
    this.#assertFree(next.name, id);
    return this.save(next);
  }

  /** Register a player that is not in the library yet (used when teams are saved or migrated). Never renames. */
  ensure(id, name) {
    if (this.get(id)) return this.get(id);
    return this.save(new LibraryPlayer({ id, name }));
  }
}
