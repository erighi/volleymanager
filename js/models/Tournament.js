import { uid } from '../core/uid.js';
import { SIDES, otherSide } from './constants.js';
import { DomainError } from './errors.js';
import { MatchConfig } from './MatchConfig.js';
import { Team } from './Team.js';

const desc = (a, b) => (a === b ? 0 : a > b ? -1 : 1);
const ratio = (value, against) => (against === 0 ? (value > 0 ? Infinity : 0) : value / against);

/** A round-robin tournament: teams, generated fixtures and live standings. */
export class Tournament {
  constructor({
    id = uid(),
    name = 'Tournament',
    config = new MatchConfig({ bestOf: 3 }),
    teams = [],
    fixtures = [],
    createdAt = Date.now(),
  }) {
    this.id = id;
    this.name = String(name).trim() || 'Tournament';
    this.config = config;
    this.teams = teams;
    this.fixtures = fixtures;
    this.createdAt = createdAt;
  }

  static create({ name, teamNames, config }) {
    const names = teamNames.map((n) => n.trim()).filter(Boolean);
    if (names.length < 2) throw new DomainError('A tournament needs at least 2 teams');
    const tournament = new Tournament({
      name,
      config,
      teams: names.map((n) => Team.withDefaultRoster(n)),
    });
    tournament.generateRoundRobin();
    return tournament;
  }

  team(id) {
    return this.teams.find((t) => t.id === id) ?? null;
  }

  /** Circle method: every team plays every other once; odd counts get byes. */
  generateRoundRobin() {
    const ids = this.teams.map((t) => t.id);
    if (ids.length % 2) ids.push(null);
    const n = ids.length;
    const fixtures = [];

    for (let round = 0; round < n - 1; round += 1) {
      for (let i = 0; i < n / 2; i += 1) {
        const a = ids[i];
        const b = ids[n - 1 - i];
        if (!a || !b) continue;
        const flip = i === 0 && round % 2 === 1; // keep the fixed team's home/away balanced
        fixtures.push({
          id: uid(),
          round: round + 1,
          homeId: flip ? b : a,
          awayId: flip ? a : b,
          matchId: null,
        });
      }
      ids.splice(1, 0, ids.pop());
    }
    this.fixtures = fixtures;
  }

  /** Fixtures grouped as [[roundNumber, fixtures[]], ...]. */
  rounds() {
    const map = new Map();
    for (const fixture of this.fixtures) {
      if (!map.has(fixture.round)) map.set(fixture.round, []);
      map.get(fixture.round).push(fixture);
    }
    return [...map.entries()];
  }

  /**
   * Table from finished matches. FIVB points: 3 for a win without a deciding
   * set, 2/1 when the deciding set was played. Ties: wins, set ratio, point ratio.
   */
  standings(matchesById) {
    const rows = new Map(
      this.teams.map((team) => [
        team.id,
        {
          team,
          played: 0,
          wins: 0,
          losses: 0,
          points: 0,
          setsFor: 0,
          setsAgainst: 0,
          ptsFor: 0,
          ptsAgainst: 0,
        },
      ]),
    );

    for (const fixture of this.fixtures) {
      const match = matchesById.get(fixture.matchId);
      if (!match || match.state.status !== 'finished') continue;
      const { setsWon, points, winner } = match.summary();
      const decider = match.config.bestOf > 1 && setsWon.home + setsWon.away === match.config.bestOf;

      for (const side of SIDES) {
        const row = rows.get(side === 'home' ? fixture.homeId : fixture.awayId);
        const opp = otherSide(side);
        row.played += 1;
        row.setsFor += setsWon[side];
        row.setsAgainst += setsWon[opp];
        row.ptsFor += points[side];
        row.ptsAgainst += points[opp];
        if (winner === side) {
          row.wins += 1;
          row.points += decider ? 2 : 3;
        } else {
          row.losses += 1;
          row.points += decider ? 1 : 0;
        }
      }
    }

    return [...rows.values()]
      .map((r) => ({
        ...r,
        setRatio: ratio(r.setsFor, r.setsAgainst),
        pointRatio: ratio(r.ptsFor, r.ptsAgainst),
      }))
      .sort(
        (a, b) =>
          desc(a.points, b.points) ||
          desc(a.wins, b.wins) ||
          desc(a.setRatio, b.setRatio) ||
          desc(a.pointRatio, b.pointRatio),
      );
  }

  toJSON() {
    return {
      id: this.id,
      name: this.name,
      config: this.config.toJSON(),
      teams: this.teams.map((t) => t.toJSON()),
      fixtures: this.fixtures,
      createdAt: this.createdAt,
    };
  }

  static fromJSON(json) {
    return new Tournament({
      ...json,
      config: MatchConfig.fromJSON(json.config),
      teams: json.teams.map((t) => Team.fromJSON(t)),
    });
  }
}
