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
    format = 'round-robin',
    venue = '',
    organizer = '',
    organizerLogo = '',
    createdAt = Date.now(),
    updatedAt = createdAt,
  }) {
    this.id = id;
    this.name = String(name).trim() || 'Tournament';
    this.config = config;
    this.teams = teams;
    this.fixtures = fixtures;
    this.venue = String(venue ?? '').trim(); // default venue for its matches
    this.organizer = String(organizer ?? '').trim(); // who runs it, and its logo (a data URL): shown on every match's scoresheet
    this.organizerLogo = organizerLogo ? String(organizerLogo) : '';
    this.format = format; // 'round-robin' (generated) or 'custom' (chosen matches)
    this.createdAt = createdAt;
    this.updatedAt = updatedAt; // last change to the plan (stamped on save); decides which copy wins when syncing with Drive
  }

  /** Called by the repository on every save. */
  touch() {
    this.updatedAt = Date.now();
  }

  /**
   * `matchups` is optional: [[homeIndex, awayIndex], ...] into `teamNames`
   * (after blanks are dropped). Without it every team plays every other once.
   * `sources` (Map name -> Team) supplies rosters from the team library; other
   * teams start with an empty roster, filled in when their match is set up.
   */
  static create({ name, teamNames, config, matchups = null, sources = new Map(), venue = '', organizer = '', organizerLogo = '' }) {
    const names = teamNames.map((n) => n.trim()).filter(Boolean);
    if (names.length < 2) throw new DomainError('A tournament needs at least 2 teams');
    const lower = names.map((n) => n.toLowerCase());
    const dupe = names.find((n, i) => lower.indexOf(n.toLowerCase()) !== i);
    if (dupe) throw new DomainError(`Two teams are called "${dupe}"`);

    const tournament = new Tournament({
      name,
      config,
      venue,
      organizer,
      organizerLogo,
      teams: names.map((n) => sources.get(n)?.snapshot() ?? new Team({ name: n })),
    });
    if (matchups) tournament.setMatchups(matchups);
    else tournament.generateRoundRobin();
    return tournament;
  }

  /** Round-robin pairs by team index (circle method); odd counts get byes. */
  static roundRobinPairs(count) {
    const ids = Array.from({ length: count }, (_, i) => i);
    if (ids.length % 2) ids.push(null);
    const n = ids.length;
    const pairs = [];
    for (let round = 0; round < n - 1; round += 1) {
      for (let i = 0; i < n / 2; i += 1) {
        const a = ids[i];
        const b = ids[n - 1 - i];
        if (a === null || b === null) continue;
        const flip = i === 0 && round % 2 === 1; // keep the fixed team's home/away balanced
        pairs.push({ round: round + 1, home: flip ? b : a, away: flip ? a : b });
      }
      ids.splice(1, 0, ids.pop());
    }
    return pairs;
  }

  team(id) {
    return this.teams.find((t) => t.id === id) ?? null;
  }

  generateRoundRobin() {
    this.format = 'round-robin';
    this.fixtures = Tournament.roundRobinPairs(this.teams.length).map(({ round, home, away }) => ({
      id: uid(),
      round,
      homeId: this.teams[home].id,
      awayId: this.teams[away].id,
      matchId: null,
    }));
  }

  /** Replace the fixtures with a chosen list of [homeIndex, awayIndex] pairs. */
  setMatchups(matchups) {
    if (!matchups.length) throw new DomainError('Add at least one match');
    const n = this.teams.length;
    const fixtures = matchups.map(([home, away], i) => {
      const valid = (x) => Number.isInteger(x) && x >= 0 && x < n;
      if (!valid(home) || !valid(away)) throw new DomainError(`Match ${i + 1}: pick two teams`);
      if (home === away) throw new DomainError(`Match ${i + 1}: a team cannot play itself`);
      return {
        id: uid(),
        round: 1,
        homeId: this.teams[home].id,
        awayId: this.teams[away].id,
        matchId: null,
      };
    });
    this.format = 'custom';
    this.fixtures = fixtures;
  }

  /** The courts that have matches, in order of first use. */
  courts() {
    return [...new Set(this.fixtures.map((f) => f.court).filter(Boolean))];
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
      format: this.format,
      venue: this.venue,
      organizer: this.organizer,
      organizerLogo: this.organizerLogo,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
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
