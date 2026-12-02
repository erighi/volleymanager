import { uid } from '../core/uid.js';
import { DomainError } from './errors.js';
import { MatchConfig } from './MatchConfig.js';
import { MatchState } from './MatchState.js';
import { Team } from './Team.js';

/**
 * A match is its two teams, its rules and an append-only list of events.
 * Everything else (`state`) is derived by replaying those events.
 */
export class Match {
  #state = null;

  constructor({
    id = uid(),
    config = new MatchConfig(),
    home,
    away,
    events = [],
    createdAt = Date.now(),
    tournamentId = null,
    fixtureId = null,
  }) {
    this.id = id;
    this.config = config;
    this.home = home;
    this.away = away;
    this.events = events;
    this.createdAt = createdAt;
    this.tournamentId = tournamentId;
    this.fixtureId = fixtureId;
  }

  /** Create a match with set 1 already started (first six players per team). */
  static create({ config, home, away, serving = 'home', tournamentId = null, fixtureId = null }) {
    const match = new Match({ config, home, away, tournamentId, fixtureId });
    match.record('startSet', { serving });
    return match;
  }

  team(side) {
    return this[side];
  }

  get title() {
    return `${this.home.name} vs ${this.away.name}`;
  }

  get state() {
    this.#state ??= MatchState.replay(this);
    return this.#state;
  }

  /** Validate and append an event. Throws DomainError and changes nothing if illegal. */
  record(type, payload = {}) {
    const event = { id: uid(), t: Date.now(), type, ...payload };
    this.state.apply(event);
    this.events.push(event);
    return event;
  }

  undo() {
    if (this.events.length <= 1) throw new DomainError('Nothing to undo');
    this.events.pop();
    this.#state = null;
  }

  summary() {
    const { setsWon, winner, status } = this.state;
    return {
      homeId: this.home.id,
      awayId: this.away.id,
      setsWon: { ...setsWon },
      points: this.state.totalPoints(),
      winner,
      finished: status === 'finished',
    };
  }

  toJSON() {
    return {
      id: this.id,
      config: this.config.toJSON(),
      home: this.home.toJSON(),
      away: this.away.toJSON(),
      events: this.events,
      createdAt: this.createdAt,
      tournamentId: this.tournamentId,
      fixtureId: this.fixtureId,
    };
  }

  static fromJSON(json) {
    return new Match({
      ...json,
      config: MatchConfig.fromJSON(json.config),
      home: Team.fromJSON(json.home),
      away: Team.fromJSON(json.away),
    });
  }
}
