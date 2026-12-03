import { EventEmitter } from '../core/EventEmitter.js';
import { DomainError } from '../models/errors.js';

/**
 * The only thing views talk to. Applies a command to the match, persists it,
 * and emits `change` (or `error` with a message for rule violations).
 */
export class MatchController extends EventEmitter {
  constructor(match, repository) {
    super();
    this.match = match;
    this.repository = repository;
  }

  get state() {
    return this.match.state;
  }

  score(side, reason = 'other', playerId = null) {
    return this.#commit(() => this.match.record('point', { side, reason, playerId }));
  }

  timeout(side) {
    return this.#commit(() => this.match.record('timeout', { side }));
  }

  substitute(side, outId, inId) {
    return this.#commit(() => this.match.record('sub', { side, outId, inId }));
  }

  /** Open rules only: close the current set (the leader wins it). */
  endSet() {
    return this.#commit(() => this.match.record('endSet'));
  }

  /** Close the match between sets (the side with more sets wins). */
  endMatch() {
    return this.#commit(() => this.match.record('endMatch'));
  }

  note(text) {
    const trimmed = String(text).trim();
    if (!trimmed) return false;
    return this.#commit(() => this.match.record('note', { text: trimmed }));
  }

  /** Start the next set. `lineups` ({home:[ids], away:[ids]}) defaults to the previous start. */
  startSet(serving, lineups) {
    const payload = {};
    if (serving) payload.serving = serving;
    if (lineups) payload.lineups = lineups;
    return this.#commit(() => this.match.record('startSet', payload));
  }

  undo() {
    return this.#commit(() => this.match.undo());
  }

  /** Pull the latest saved copy (another tab may have changed it). */
  reload() {
    const fresh = this.repository.get(this.match.id);
    if (fresh) this.match = fresh;
    this.emit('change');
  }

  #commit(action) {
    try {
      action();
      this.repository.save(this.match);
      this.emit('change');
      return true;
    } catch (error) {
      if (error instanceof DomainError) {
        this.emit('error', error.message);
        return false;
      }
      throw error;
    }
  }
}
