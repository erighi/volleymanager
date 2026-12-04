import {
  CREDITED_REASONS,
  GRADES,
  REASONS,
  SIDES,
  SIDE_SWITCH_POINTS,
  SKILLS,
  otherSide,
} from './constants.js';
import { DomainError } from './errors.js';
import { rotate } from './rotation.js';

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
    /** Match clock: runs from the first whistle until the match ends. */
    this.clock = { startedAt: null, endedAt: null };
    /** Coach data: scouting marks, and substitutions queued for later. */
    this.scouting = [];
    this.plans = { home: [], away: [] };
    /** The toss waiting for its set to start (null once used), and every toss so far. */
    this.toss = null;
    this.tosses = [];
    /** Lineups confirmed for the coming set, waiting for the referee's first whistle (null once used). */
    this.pendingLineups = null;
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

  /**
   * Where the match is in its sequence:
   *   toss -> lineup -> whistle -> set 1 -> lineup -> whistle -> set 2 -> ...
   *   -> (toss -> lineup -> whistle -> deciding set) -> end
   * The match and every set start at the referee's first whistle.
   * 'toss' | 'lineup' | 'whistle' | 'set' | 'finished'
   */
  get phase() {
    if (this.winner) return 'finished';
    if (this.isLive) return 'set';
    if (this.needsToss(this.nextSetNumber) && !this.toss) return 'toss';
    return this.pendingLineups ? 'whistle' : 'lineup';
  }

  /** The first set and a deciding set start with a toss; the others alternate the first serve. */
  needsToss(setNumber) {
    return setNumber === 1 || this.config.isDecidingSet(setNumber);
  }

  /**
   * The whole sequence as a list, each item marked done / current / upcoming / skipped.
   * Automatic rules show every set the format allows; open rules show the sets played
   * so far plus the next one.
   */
  phasePlan() {
    const total =
      this.config.bestOf ??
      (this.phase === 'finished' ? this.sets.length : this.isLive ? this.current.number : this.nextSetNumber);
    const items = [];
    for (let n = 1; n <= total; n += 1) {
      if (this.needsToss(n)) items.push({ id: `toss-${n}`, kind: 'toss', set: n, label: 'Toss' });
      items.push({ id: `lineup-${n}`, kind: 'lineup', set: n, label: 'Lineup' });
      items.push({ id: `whistle-${n}`, kind: 'whistle', set: n, label: 'Whistle' });
      items.push({ id: `set-${n}`, kind: 'set', set: n, label: `Set ${n}` });
    }
    items.push({ id: 'end', kind: 'end', set: null, label: 'End' });

    const finished = this.phase === 'finished';
    const currentId = finished
      ? 'end'
      : this.phase === 'set'
        ? `set-${this.current.number}`
        : `${this.phase}-${this.nextSetNumber}`;
    const currentIndex = items.findIndex((item) => item.id === currentId);

    return items.map((item, index) => {
      let status = 'upcoming';
      if (finished) status = item.kind === 'end' || item.set <= this.sets.length ? 'done' : 'skipped';
      else if (index < currentIndex) status = 'done';
      else if (index === currentIndex) status = 'current';
      return { ...item, status };
    });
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

  elapsedMs(now = Date.now()) {
    if (this.clock.startedAt == null) return 0;
    return Math.max(0, (this.clock.endedAt ?? now) - this.clock.startedAt);
  }

  /** Milliseconds left on the time limit, or null when there is no limit. */
  timeLeftMs(now = Date.now()) {
    const limit = this.config.timeLimitMs;
    return limit === null ? null : Math.max(0, limit - this.elapsedMs(now));
  }

  isTimeUp(now = Date.now()) {
    return this.timeLeftMs(now) === 0 && this.status !== 'finished';
  }

  /** Per-skill { count, sum } for one player, optionally limited to one set. */
  scoutOf(playerId, { set = null } = {}) {
    const totals = Object.fromEntries(Object.keys(SKILLS).map((skill) => [skill, { count: 0, sum: 0 }]));
    for (const mark of this.scouting) {
      if (mark.playerId !== playerId || (set !== null && mark.set !== set)) continue;
      totals[mark.skill].count += 1;
      totals[mark.skill].sum += mark.grade;
    }
    return totals;
  }

  scoutCount(playerId) {
    return this.scouting.filter((m) => m.playerId === playerId).length;
  }

  /** Per-skill { count, sum } for a whole team, optionally for one set. */
  scoutTeam(side, { set = null } = {}) {
    const totals = Object.fromEntries(Object.keys(SKILLS).map((skill) => [skill, { count: 0, sum: 0 }]));
    for (const mark of this.scouting) {
      if (mark.side !== side || (set !== null && mark.set !== set)) continue;
      totals[mark.skill].count += 1;
      totals[mark.skill].sum += mark.grade;
    }
    return totals;
  }

  // ---- reducer ----------------------------------------------------------

  apply(event) {
    switch (event.type) {
      case 'toss':
        return this.#toss(event);
      case 'lineup':
        return this.#lineup(event);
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
      case 'scout':
        return this.#scout(event);
      case 'planSub':
        return this.#planSub(event);
      case 'dropPlan':
        return this.#dropPlan(event);
      case 'endSet':
        return this.#endSet(event);
      case 'endMatch':
        return this.#endMatch(event);
      default:
        throw new DomainError(`Unknown event "${event.type}"`);
    }
  }

  /**
   * The toss decides who serves first and which team starts on the left. The winner
   * picks one of the two (serve/receive, or a side) and the other team picks the other,
   * so any combination is a valid outcome: `{ winner, serving, left }`.
   * Older records said `choice: 'serve' | 'receive'` and no side.
   */
  #toss(event) {
    if (this.winner) throw new DomainError('The match is finished');
    if (this.isLive) throw new DomainError('Finish the current set first');
    const number = this.nextSetNumber;
    if (!this.needsToss(number)) throw new DomainError(`There is no toss before set ${number}`);
    if (this.toss) throw new DomainError('The toss is already done');
    const { winner } = event;
    this.#assertSide(winner);
    const serving = event.serving ?? (event.choice === 'serve' ? winner : otherSide(winner));
    const left = event.left ?? 'home';
    if (!SIDES.includes(serving) || !SIDES.includes(left)) {
      throw new DomainError('The toss decides who serves first and who starts on the left');
    }
    this.toss = { set: number, winner, serving, left };
    this.tosses.push(this.toss);
    this.#log(
      { ...event, side: winner },
      `Toss: ${this.#name(winner)} win. ${this.tossText(this.toss)}`,
      { number, score: zero() },
    );
  }

  /** "North serve first. South start on the left." */
  tossText({ serving, left }) {
    return `${this.#name(serving)} serve first. ${this.#name(left)} start on the left.`;
  }

  /**
   * Which team is on the left of the court right now. During a set that follows
   * the set (and the change at 8 points in a deciding set). Between sets it is
   * where the next set will start, so the screen swaps as soon as a set ends.
   */
  get leftSide() {
    const set = this.current;
    if (!set) return this.toss?.left ?? 'home';
    const playedLeft = set.swapped ? otherSide(set.left) : set.left;
    if (this.isLive || this.winner) return playedLeft;
    return this.toss?.left ?? otherSide(set.left);
  }

  get rightSide() {
    return otherSide(this.leftSide);
  }

  /** Confirm who starts where. The set itself starts at the first whistle (startSet). */
  #lineup(event) {
    if (this.winner) throw new DomainError('The match is finished');
    if (this.isLive) throw new DomainError('Finish the current set first');
    if (this.needsToss(this.nextSetNumber) && !this.toss) throw new DomainError('Do the toss first');
    const lineups = event.lineups;
    if (!lineups) throw new DomainError('A lineup is needed');
    SIDES.forEach((side) => this.#assertLineup(side, lineups[side]));
    this.pendingLineups = { home: [...lineups.home], away: [...lineups.away] };
    this.#log(event, `Lineup set for set ${this.nextSetNumber}`);
  }

  /** The referee's first whistle: the match (or the next set) starts. */
  #startSet(event) {
    if (this.winner) throw new DomainError('The match is finished');
    if (this.isLive) throw new DomainError('Finish the current set first');
    // An explicit `serving` (older records) stands in for the toss.
    if (this.needsToss(this.nextSetNumber) && !this.toss && event.serving === undefined) {
      throw new DomainError('Do the toss first');
    }

    const previous = this.current;
    const lineups = event.lineups ??
      this.pendingLineups ??
      previous?.startLineups ?? {
        home: this.match.home.defaultLineup(),
        away: this.match.away.defaultLineup(),
      };
    SIDES.forEach((side) => this.#assertLineup(side, lineups[side]));

    const serving =
      event.serving ?? this.toss?.serving ?? (previous ? otherSide(previous.firstServer) : 'home');
    this.#assertSide(serving);

    const left = event.left ?? this.toss?.left ?? (previous ? otherSide(previous.left ?? 'home') : 'home');
    this.#assertSide(left);

    const set = {
      number: this.nextSetNumber,
      score: zero(),
      serving,
      firstServer: serving,
      left, // team on the left when the set starts
      swapped: false, // true once they changed sides at 8 points (deciding set)
      startedAt: event.t ?? null, // the referee's first whistle
      startLineups: { home: [...lineups.home], away: [...lineups.away] },
      lineups: { home: [...lineups.home], away: [...lineups.away] },
      timeouts: zero(),
      rotations: zero(),
      subs: zero(),
      winner: null,
    };
    this.sets.push(set);
    this.toss = null;
    this.pendingLineups = null;
    if (this.clock.startedAt == null) this.clock.startedAt = event.t ?? null;
    this.#log(event, `Whistle: set ${set.number} starts, ${this.#name(serving)} serving`, set);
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

    if (this.clock.startedAt == null) this.clock.startedAt = event.t ?? null;
    set.score[side] += 1;
    if (side !== set.serving) {
      // Side-out: the receiving team wins the rally, rotates and serves.
      set.serving = side;
      set.lineups[side] = rotate(set.lineups[side]);
      set.rotations[side] += 1;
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

    // Deciding set: the teams change sides when the first team reaches 8 points.
    if (
      !set.winner &&
      !set.swapped &&
      this.config.isDecidingSet(set.number) &&
      Math.max(set.score.home, set.score.away) >= SIDE_SWITCH_POINTS
    ) {
      set.swapped = true;
      this.#log({ ...event, type: 'swap' }, `Teams change sides. ${this.#name(this.leftSide)} now on the left`, set);
    }
  }

  #timeout(event) {
    const set = this.#liveSet();
    this.#assertSide(event.side);
    const timeoutLimit = this.config.timeoutsPerSet;
    if (timeoutLimit !== null && set.timeouts[event.side] >= timeoutLimit) {
      throw new DomainError('No timeouts left this set');
    }
    set.timeouts[event.side] += 1;
    this.#log(event, `Timeout ${this.#name(event.side)}`, set);
  }

  #sub(event) {
    const set = this.#liveSet();
    const { side, outId, inId } = event;
    this.#assertSide(side);
    const subLimit = this.config.subsPerSet;
    if (subLimit !== null && set.subs[side] >= subLimit) {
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
    if (event.planId) this.plans[side] = this.plans[side].filter((p) => p.id !== event.planId);
    this.#log(
      event,
      `${this.#name(side)}: ${team.player(inId).label} replaces ${team.player(outId).label}`,
      set,
    );
  }

  /** Free note. Optionally about one player (`side` + `playerId`), e.g. an opposing hitter. */
  #note(event) {
    const player = event.playerId ? this.match.team(event.side)?.player(event.playerId) : null;
    const about = player ? ` (${this.#name(event.side)} ${player.label})` : '';
    this.#log({ ...event, side: player ? event.side : null }, `Note${about}: ${event.text}`, this.current);
  }

  /** Coach scouting mark: one graded touch (0 to 3) by one player. Never changes the score. */
  #scout(event) {
    const set = this.current;
    if (!set) throw new DomainError('Start a set first');
    const { side, playerId, skill, grade } = event;
    this.#assertSide(side);
    const player = this.match.team(side).player(playerId);
    if (!player) throw new DomainError('That player is not on this team');
    if (!(skill in SKILLS)) throw new DomainError(`Unknown skill "${skill}"`);
    if (!Number.isInteger(grade) || grade < 0 || grade > 3) throw new DomainError('Grade must be 0 to 3');

    this.scouting.push({ id: event.id, set: set.number, side, playerId, skill, grade });
    this.#log(event, `${this.#name(side)}: ${SKILLS[skill]} ${grade} (${GRADES[grade]}) · ${player.label}`, set);
  }

  /** Queue a substitution to make later with one tap. */
  #planSub(event) {
    const { side, outId, inId } = event;
    this.#assertSide(side);
    const team = this.match.team(side);
    if (!team.player(outId) || !team.player(inId) || outId === inId) {
      throw new DomainError('Choose two different players from this team');
    }
    if (this.plans[side].some((p) => p.outId === outId && p.inId === inId)) {
      throw new DomainError('That substitution is already planned');
    }
    this.plans[side].push({ id: event.id, outId, inId });
    this.#log(event, `Planned: ${team.player(inId).label} for ${team.player(outId).label}`, this.current);
  }

  #dropPlan(event) {
    const { side, planId } = event;
    this.#assertSide(side);
    const index = this.plans[side].findIndex((p) => p.id === planId);
    if (index < 0) throw new DomainError('That plan no longer exists');
    this.plans[side].splice(index, 1);
    this.#log(event, 'Planned substitution cancelled', this.current);
  }

  // ---- helpers ----------------------------------------------------------

  /** Automatic set end: target with a winBy lead, or the cap if one is set. */
  #checkSetEnd(set, side, event) {
    if (!this.config.isAutomatic) return; // open rules: the scorer ends sets
    const target = this.config.targetFor(set.number);
    const cap = this.config.capFor(set.number);
    const mine = set.score[side];
    const theirs = set.score[otherSide(side)];
    const reachedCap = cap !== null && mine >= cap;
    const wonByMargin = mine >= target && mine - theirs >= this.config.winBy;
    if (reachedCap || wonByMargin) this.#finishSet(set, side, event);
  }

  #finishSet(set, side, event) {
    set.winner = side;
    this.setsWon[side] += 1;
    const needed = this.config.setsToWin;
    if (needed !== null && this.setsWon[side] >= needed) {
      this.winner = side;
      this.clock.endedAt = event.t ?? null;
    }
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

  /** Manual: the scorer closes the live set; the leader takes it. */
  #endSet(event) {
    const set = this.#liveSet();
    if (this.config.isAutomatic) throw new DomainError('Sets end automatically under these rules');
    const { home, away } = set.score;
    if (home === away) throw new DomainError('The score is level, so there is no set winner yet');
    this.#finishSet(set, home > away ? 'home' : 'away', event);
  }

  /** Manual: close the match between sets; the side with more sets wins. */
  #endMatch(event) {
    if (this.winner) throw new DomainError('The match is already finished');
    if (this.isLive) throw new DomainError('End the current set first');
    const { home, away } = this.setsWon;
    if (home === away) throw new DomainError('Sets are level, so there is no match winner yet');
    this.winner = home > away ? 'home' : 'away';
    this.clock.endedAt = event.t ?? null;
    this.log.push({
      id: event.id,
      type: 'matchEnd',
      set: this.current?.number ?? 0,
      side: this.winner,
      text: `Match to ${this.#name(this.winner)} (${home}–${away} in sets)`,
      score: `${home}–${away}`,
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
