import { uid } from '../core/uid.js';
import { SIDES } from './constants.js';
import { DomainError } from './errors.js';
import { MatchConfig } from './MatchConfig.js';
import { MatchDetails } from './MatchDetails.js';
import { MatchState } from './MatchState.js';
import { Team } from './Team.js';

/**
 * A match is its two teams, its rules and an append-only list of events.
 * Everything else (`state`) is derived by replaying those events.
 *
 * Two parts are stored separately (see MatchLibrary):
 *   info    id, teams, rules, tournament link, details (date, venue, referee).
 *           Shared by every role.
 *   record  events + meta. Belongs to ONE role: the scorer's official record
 *           and the coach's own scouting record never mix.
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
    details = new MatchDetails(),
    role = null,
    meta = {},
  }) {
    this.id = id;
    this.details = MatchDetails.fromJSON(details); // date, venue, referee, phases (shared info)
    this.role = role; // id of the role whose record this is (null for a bare match)
    this.meta = meta; // role-private settings, e.g. the coach's chosen team
    this.config = config;
    this.home = home;
    this.away = away;
    this.events = events;
    this.createdAt = createdAt;
    this.tournamentId = tournamentId;
    this.fixtureId = fixtureId;
    // A coach may use a team of their own library for their side (see TeamLink). The shared info keeps the listed team.
    const link = this.meta?.teamLink;
    if (link && SIDES.includes(link.side)) {
      this.sharedTeams = { home: this.home, away: this.away };
      this[link.side] = Team.fromJSON(link.team);
      this.meta.mySide = link.side;
    }
  }

  get isLinked() {
    return Boolean(this.sharedTeams);
  }

  /** 'home' or 'away': the side that uses the coach's own library team, or null. */
  get teamLinkSide() {
    return this.meta?.teamLink?.side ?? null;
  }

  /** Use `team` (a snapshot of a library team) for `side` in this role's view. Only before this role has recorded anything. */
  linkTeam(side, team) {
    if (!SIDES.includes(side)) throw new DomainError(`Unknown side "${side}"`);
    if (this.events.length) throw new DomainError('You have already recorded events: the team can no longer be changed');
    this.sharedTeams ??= { home: this.home, away: this.away };
    this[side] = team;
    this.meta.teamLink = { side, team: team.toJSON() };
    this.meta.mySide = side;
    this.#state = null;
  }

  /** A new match, waiting at the toss: no events yet. */
  static create({ config, home, away, tournamentId = null, fixtureId = null, details, role = null }) {
    // The scorer's official record closes a set, and the match, only when the scorer confirms it (MatchState `confirmEnd`).
    const meta = role === 'scorer' ? { confirmEnd: true, confirmSets: true } : {};
    return new Match({ config, home, away, tournamentId, fixtureId, details, role, meta });
  }

  /** Rebuild a role's view of a match from the shared info and that role's saved record. */
  static fromParts(info, record, role) {
    const match = new Match({
      ...info,
      config: MatchConfig.fromJSON(info.config),
      home: Team.fromJSON(info.home),
      away: Team.fromJSON(info.away),
      events: [...(record?.events ?? [])],
      meta: { ...(record?.meta ?? {}) },
      role,
    });
    return match;
  }

  team(side) {
    return this[side];
  }

  /** The side the coach is scouting for ("us"). */
  get mySide() {
    return this.meta.mySide ?? 'home';
  }

  setMySide(side) {
    if (!SIDES.includes(side)) throw new DomainError(`Unknown side "${side}"`);
    this.meta.mySide = side;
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

  /**
   * Change a team's roster (its players and captain). Allowed until the first whistle; after that, never.
   * A lineup that is already confirmed must still be playable: its players stay and the captain does not change.
   * Returns true when something changed.
   */
  replaceRoster(side, players, captainId) {
    if (this.state.current) throw new DomainError('The match has started: rosters can no longer be changed');
    const team = this.team(side);
    const changed = JSON.stringify([team.players, team.captainId]) !== JSON.stringify([players, captainId]);
    const confirmed = this.state.pendingLineups?.[side];
    if (confirmed) {
      const ids = new Set(players.map((p) => p.id));
      if (!confirmed.every((id) => ids.has(id)) || captainId !== team.captainId) {
        throw new DomainError('The lineup is already confirmed: undo it before changing those players or the captain');
      }
    }
    team.players = players;
    team.captainId = captainId;
    this.#state = null;
    return changed;
  }

  undo() {
    if (!this.events.length) throw new DomainError('Nothing to undo');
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

  /** The shared part: identical for every role. */
  infoJSON() {
    return {
      id: this.id,
      config: this.config.toJSON(),
      home: (this.sharedTeams?.home ?? this.home).toJSON(),
      away: (this.sharedTeams?.away ?? this.away).toJSON(),
      createdAt: this.createdAt,
      tournamentId: this.tournamentId,
      fixtureId: this.fixtureId,
      details: this.details.toJSON(),
    };
  }

  /** This role's private part. */
  recordJSON() {
    // a linked team is saved as it is now (the coach may have edited the roster)
    const meta = this.sharedTeams ? { ...this.meta, teamLink: { side: this.teamLinkSide, team: this[this.teamLinkSide].toJSON() } } : this.meta;
    return { events: this.events, meta };
  }

  /** Everything in one object (tests, export). Storage uses infoJSON + recordJSON. */
  toJSON() {
    return { ...this.infoJSON(), ...this.recordJSON(), role: this.role };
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
