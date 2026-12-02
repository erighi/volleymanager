import { CREDITED_REASONS, REASONS, SIDES, otherSide } from './constants.js';
import { DomainError } from './errors.js';

const rotate = (lineup) => [...lineup.slice(1), lineup[0]];
const zero = () => ({ home: 0, away: 0 });
const emptyStat = () => ({ points: 0, attack: 0, ace: 0, block: 0 });

/**
 * Everything derived from a match's event list: scores, rotations, timeouts,
 * substitutions, stats and the readable log. Built by replaying events, so
 * undo is just "drop the last event and replay".
 *
 * `apply()` validates before it mutates, so a rejected event leaves the state
 * untouched.
 */
export class MatchState {
  constructor(match) {
    this.match = match;
    this.config = match.config;
    this.sets = [];
    this.setsWon = zero();
    this.winner = null;
    this.log = [];
    this.stats = new Map();
    this.reasonTotals = { home: {}, away: {} };
  }

  static replay(match) {
    const state = new MatchState(match);
    match.events.forEach((event) => state.apply(event));
    return state;
  }

  // ---- queries ----------------------------------------------------------

  get current() {
    return this.sets.at(-1) ?? null;
  }

  /** 'live' | 'between_sets' | 'finished' */
  get status() {
    if (this.winner) return 'finished';
    return this.current && !this.current.winner ? 'live' : 'between_sets';
  }

  get isLive() {
    return this.status === 'live';
  }

  get nextSetNumber() {
    return this.sets.length + 1;
  }

  totalPoints() {
    return this.sets.reduce(
      (sum, set) => ({ home: sum.home + set.score.home, away: sum.away + set.score.away }),
      zero(),
    );
  }

  statFor(playerId) {
    return this.stats.get(playerId) ?? emptyStat();
  }

  benchOf(side) {
    const onCourt = new Set(this.current.lineups[side]);
    return this.match.team(side).players.filter((p) => !onCourt.has(p.id));
  }

  // ---- reducer ----------------------------------------------------------

  apply(event) {
    switch (event.type) {
      case 'startSet':
        return this.#startSet(event);
      case 'point':
        return this.#point(event);
      case 'timeout':
        return this.#timeout(event);
      case 'sub':
        return this.#sub(event);
      case 'note':
        return this.#note(event);
      default:
        throw new DomainError(`Unknown event "${event.type}"`);
    }
  }

  #startSet(event) {
    if (this.winner) throw new DomainError('The match is finished');
    if (this.isLive) throw new DomainError('Finish the current set first');

    const previous = this.current;
    const lineups = event.lineups ??
      previous?.startLineups ?? {
        home: this.match.home.defaultLineup(),
        away: this.match.away.defaultLineup(),
      };
    SIDES.forEach((side) => this.#assertLineup(side, lineups[side]));

    const serving = event.serving ?? (previous ? otherSide(previous.firstServer) : 'home');
    this.#assertSide(serving);

    const set = {
      number: this.nextSetNumber,
      score: zero(),
      serving,
      firstServer: serving,
      startLineups: { home: [...lineups.home], away: [...lineups.away] },
      lineups: { home: [...lineups.home], away: [...lineups.away] },
      timeouts: zero(),
      subs: zero(),
      winner: null,
    };
    this.sets.push(set);
    this.#log(event, `Set ${set.number} starts, ${this.#name(serving)} serving`, set);
  }

  #point(event) {
    const set = this.#liveSet();
    const { side, reason = 'other', playerId = null } = event;
    this.#assertSide(side);
    if (!(reason in REASONS)) throw new DomainError(`Unknown point type "${reason}"`);

    const credited = playerId && CREDITED_REASONS.has(reason) ? playerId : null;
    if (credited && !this.match.team(side).player(credited)) {
      throw new DomainError('That player is not on this team');
    }

    set.score[side] += 1;
    if (side !== set.serving) {
      // Side-out: the receiving team wins the rally, rotates and serves.
      set.serving = side;
      set.lineups[side] = rotate(set.lineups[side]);
    }
    this.reasonTotals[side][reason] = (this.reasonTotals[side][reason] ?? 0) + 1;

    let player = null;
    if (credited) {
      player = this.match.team(side).player(credited);
      const stat = this.#stat(credited);
      stat[reason] += 1;
      stat.points += 1;
    }

    const who = player ? ` · ${player.label}` : '';
    const text =
      reason === 'other'
        ? `${this.#name(side)} scores`
        : `${this.#name(side)}: ${REASONS[reason]}${who}`;
    this.#log(event, text, set);
    this.#checkSetEnd(set, side, event);
  }

  #timeout(event) {
    const set = this.#liveSet();
    this.#assertSide(event.side);
    if (set.timeouts[event.side] >= this.config.timeoutsPerSet) {
      throw new DomainError('No timeouts left this set');
    }
    set.timeouts[event.side] += 1;
    this.#log(event, `Timeout ${this.#name(event.side)}`, set);
  }

  #sub(event) {
    const set = this.#liveSet();
    const { side, outId, inId } = event;
    this.#assertSide(side);
    if (set.subs[side] >= this.config.subsPerSet) {
      throw new DomainError('No substitutions left this set');
    }
    const team = this.match.team(side);
    const lineup = set.lineups[side];
    const index = lineup.indexOf(outId);
    if (index < 0) throw new DomainError('That player is not on court');
    if (!team.player(inId) || lineup.includes(inId)) {
      throw new DomainError('Choose a player from the bench');
    }
    lineup[index] = inId;
    set.subs[side] += 1;
    this.#log(
      event,
      `${this.#name(side)}: ${team.player(inId).label} replaces ${team.player(outId).label}`,
      set,
    );
  }

  #note(event) {
    this.#log(event, `Note: ${event.text}`, this.current);
  }

  // ---- helpers ----------------------------------------------------------

  #checkSetEnd(set, side, event) {
    const target = this.config.targetFor(set.number);
    const mine = set.score[side];
    const theirs = set.score[otherSide(side)];
    if (mine < target || mine - theirs < this.config.winBy) return;

    set.winner = side;
    this.setsWon[side] += 1;
    if (this.setsWon[side] >= this.config.setsToWin) this.winner = side;
    const result = `${set.score.home}–${set.score.away}`;
    this.log.push({
      id: event.id,
      type: 'setEnd',
      set: set.number,
      side,
      text: `Set ${set.number} to ${this.#name(side)} (${result})`,
      score: result,
    });
  }

  #liveSet() {
    if (!this.isLive) throw new DomainError('There is no set in progress');
    return this.current;
  }

  #assertSide(side) {
    if (!SIDES.includes(side)) throw new DomainError(`Unknown side "${side}"`);
  }

  #assertLineup(side, lineup) {
    const team = this.match.team(side);
    const valid =
      Array.isArray(lineup) &&
      lineup.length === 6 &&
      new Set(lineup).size === 6 &&
      lineup.every((id) => team.player(id));
    if (!valid) throw new DomainError(`${team.name} needs six different players on court`);
  }

  #stat(playerId) {
    if (!this.stats.has(playerId)) this.stats.set(playerId, emptyStat());
    return this.stats.get(playerId);
  }

  #name(side) {
    return this.match.team(side).name;
  }

  #log(event, text, set) {
    this.log.push({
      id: event.id,
      type: event.type,
      set: set?.number ?? 0,
      side: event.side ?? null,
      text,
      score: set ? `${set.score.home}–${set.score.away}` : '',
    });
  }
}
