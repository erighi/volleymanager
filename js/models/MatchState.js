import {
  CREDITED_REASONS,
  EARLY_REASONS,
  FORMATIONS,
  GHOST_ID,
  LEGACY_GRADE_LEVEL,
  LEVELS,
  SANCTIONS,
  SANCTION_RULES,
  MATCH_SIGNERS,
  REASONS,
  SIDES,
  SIDE_SWITCH_POINTS,
  SKILLS,
  otherSide,
} from './constants.js';
import { clockTime } from '../core/time.js';
import { DomainError } from './errors.js';
import { rotate, withGhost } from './rotation.js';

const zero = () => ({ home: 0, away: 0 });
const emptyStat = () => ({ points: 0, attack: 0, ace: 0, block: 0, errors: 0 });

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
    /**
     * Automatic rules, scorer's record: a set (or the match) has been won on the court but the scorer has not
     * confirmed it yet, so it is not recorded. { kind: 'set' | 'match', set: number, side, t } or null.
     */
    this.decided = null;
    this.log = [];
    /** Match clock: runs from the first whistle until the match ends. */
    this.clock = { startedAt: null, endedAt: null };
    /** Coach data: how points were won, per player and per team; scouting marks; substitutions queued for later. */
    this.stats = new Map();
    this.reasonTotals = { home: {}, away: {} }; // by the team that won the point
    this.scouting = [];
    this.plans = { home: [], away: [] };
    /** Players who left the match for good (injured, say) under the 5 player rule, per side. */
    this.out = { home: new Set(), away: new Set() };
    /** The toss waiting for its set to start (null once used), and every toss so far. */
    this.toss = null;
    this.tosses = [];
    /** Lineups confirmed for the coming set, waiting for the referee's first whistle (null once used). */
    this.pendingLineups = null;
    this.pendingCaptains = { home: null, away: null }; // game captains appointed with the confirmed lineup
    /** The formation each team plays (5-1, 4-2, 6-2 or none). It carries over from set to set until changed. */
    this.formation = { home: 'none', away: 'none' };
    /** The signatures of the coach or captain who handed in each roster (PNG data URLs). */
    this.rosterSignatures = { home: null, away: null };
    /** The signatures after the match: captainHome, captainAway, referee1, referee2, scorer (PNG data URLs). */
    this.matchSignatures = Object.fromEntries(Object.keys(MATCH_SIGNERS).map((k) => [k, null]));
    this.skipped = []; // stored events that no longer pass the rules (see replay)
  }

  static replay(match) {
    const state = new MatchState(match);
    // Stored events were legal when recorded. Rules can tighten between versions, so
    // an event that no longer passes is skipped (and kept in `skipped`) rather than
    // making the whole match unreadable. New events are still judged strictly by `record`.
    match.events.forEach((event) => {
      try {
        state.apply(event);
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        if (event.type === 'point') {
          // Keep the point on the board; only the detail that no longer passes is dropped.
          try {
            state.apply({ ...event, reason: 'other', playerId: null });
            return;
          } catch {
            // fall through: the point itself is not valid
          }
        }
        state.skipped.push({ event, reason: error.message });
      }
    });
    return state;
  }

  // ---- queries ----------------------------------------------------------

  get current() {
    return this.sets.at(-1) ?? null;
  }

  /** 'live' | 'between_sets' | 'awaiting_end' (a set or the match is decided, not yet confirmed) | 'finished' */
  get status() {
    if (this.winner) return 'finished';
    if (this.decided) return 'awaiting_end';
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
   * 'toss' | 'lineup' | 'whistle' | 'set' | 'confirm' (waiting for the scorer to end the match) | 'finished'
   */
  get phase() {
    if (this.winner) return 'finished';
    if (this.decided) return this.decided.kind === 'match' ? 'confirm' : 'set';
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
      (this.phase === 'finished' || this.phase === 'confirm' ? this.sets.length : this.isLive ? this.current.number : this.nextSetNumber);
    const items = [];
    for (let n = 1; n <= total; n += 1) {
      if (this.needsToss(n)) items.push({ id: `toss-${n}`, kind: 'toss', set: n, label: 'Toss' });
      items.push({ id: `lineup-${n}`, kind: 'lineup', set: n, label: 'Lineup' });
      items.push({ id: `whistle-${n}`, kind: 'whistle', set: n, label: 'Whistle' });
      items.push({ id: `set-${n}`, kind: 'set', set: n, label: `Set ${n}` });
    }
    items.push({ id: 'end', kind: 'end', set: null, label: 'End' });

    const finished = this.phase === 'finished';
    const over = finished || this.phase === 'confirm'; // the match is decided: no more sets will be played
    const currentId = over
      ? 'end'
      : this.phase === 'set'
        ? `set-${this.current.number}`
        : `${this.phase}-${this.nextSetNumber}`;
    const currentIndex = items.findIndex((item) => item.id === currentId);

    return items.map((item, index) => {
      let status = 'upcoming';
      if (over) status = item.kind === 'end' ? (finished ? 'done' : 'current') : item.set <= this.sets.length ? 'done' : 'skipped';
      else if (index < currentIndex) status = 'done';
      else if (index === currentIndex) status = 'current';
      return { ...item, status };
    });
  }

  /**
   * The trail so far: the phases reached, oldest first, the last one current.
   * Upcoming and skipped phases are left out; the trail grows as the match advances.
   */
  breadcrumbs() {
    const trail = this.phasePlan().filter((item) => item.status === 'done' || item.status === 'current');
    if (this.phase === 'finished') trail.at(-1).status = 'current';
    return trail;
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

  #stat(playerId) {
    if (!this.stats.has(playerId)) this.stats.set(playerId, emptyStat());
    return this.stats.get(playerId);
  }

  benchOf(side) {
    const onCourt = new Set(this.current.lineups[side]);
    return this.match.team(side).players.filter((p) => !onCourt.has(p.id) && !this.out[side].has(p.id));
  }

  /** Numbers for the recap of one set, worked out from the point log. */
  setRecap(number) {
    const set = this.sets.find((x) => x.number === number);
    if (!set) return null;
    const pending = !set.winner && this.decided?.set === number; // won, waiting for the scorer to confirm
    const endedAt = set.endedAt ?? (pending ? this.decided.t : null);
    const zero = () => ({ home: 0, away: 0 });
    const longestRun = zero();
    const biggestLead = zero();
    let run = { side: null, length: 0 };
    let leader = null;
    let leadChanges = 0;
    let level = 0;
    for (const entry of this.log) {
      if (entry.set !== number || entry.type !== 'point') continue;
      const [home, away] = entry.score.split('–').map(Number);
      run = run.side === entry.side ? { side: entry.side, length: run.length + 1 } : { side: entry.side, length: 1 };
      longestRun[run.side] = Math.max(longestRun[run.side], run.length);
      if (home > away) biggestLead.home = Math.max(biggestLead.home, home - away);
      if (away > home) biggestLead.away = Math.max(biggestLead.away, away - home);
      const now = home === away ? null : home > away ? 'home' : 'away';
      if (now && leader && now !== leader) leadChanges += 1;
      if (now) leader = now;
      if (home === away) level += 1;
    }
    return {
      number,
      startedAt: set.startedAt ?? null,
      endedAt,
      score: { ...set.score },
      winner: set.winner ?? (pending ? this.decided.side : null),
      durationMs: set.startedAt != null && endedAt != null ? Math.max(0, endedAt - set.startedAt) : null,
      longestRun,
      biggestLead,
      leadChanges,
      timeouts: { ...set.timeouts },
      subs: { ...set.subs },
    };
  }

  isLocked(side, playerId) {
    return this.current.locked[side].includes(playerId);
  }

  /**
   * Who may come on for `outId`. A substitute can only be replaced by the player they
   * stood in for, and a player who went out can only return for their replacement.
   * Everyone else is free to take a fresh player's place.
   */
  subOptions(side, outId) {
    if (this.isLocked(side, outId)) return [];
    const marks = this.current.replacing[side];
    if (marks[outId]) return this.benchOf(side).filter((p) => p.id === marks[outId]);
    const replaced = new Set(Object.values(marks));
    return this.benchOf(side).filter((p) => !replaced.has(p.id) && !this.isLocked(side, p.id));
  }

  elapsedMs(now = Date.now()) {
    if (this.clock.startedAt == null) return 0;
    return Math.max(0, (this.clock.endedAt ?? this.decided?.t ?? now) - this.clock.startedAt);
  }

  /** Milliseconds left on the time limit, or null when there is no limit. */
  timeLeftMs(now = Date.now()) {
    const limit = this.config.timeLimitMs;
    return limit === null ? null : Math.max(0, limit - this.elapsedMs(now));
  }

  isTimeUp(now = Date.now()) {
    return this.timeLeftMs(now) === 0 && this.status !== 'finished' && this.status !== 'awaiting_end';
  }

  /** Per-skill { count, sum } for one player, optionally limited to one set. */
  scoutOf(playerId, { set = null } = {}) {
    const totals = Object.fromEntries(Object.keys(SKILLS).map((skill) => [skill, { count: 0, sum: 0 }]));
    for (const mark of this.scouting) {
      if (mark.playerId !== playerId || (set !== null && mark.set !== set)) continue;
      totals[mark.skill].count += 1;
      totals[mark.skill].sum += mark.level;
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
      totals[mark.skill].sum += mark.level;
    }
    return totals;
  }

  // ---- reducer ----------------------------------------------------------

  /** True once the serve of the current rally has been scouted (the coach's serve-first flow). */
  get serveScouted() {
    return this.#serveScouted;
  }

  #serveScouted = false;

  apply(event) {
    // A new rally starts after every point, removal of points or set start.
    if (event.type === 'point' || event.type === 'removePoints' || event.type === 'startSet') this.#serveScouted = false;
    switch (event.type) {
      case 'toss':
        return this.#toss(event);
      case 'lineup':
        return this.#lineup(event);
      case 'startSet':
        return this.#startSet(event);
      case 'point':
        return this.#point(event);
      case 'removePoints':
        return this.#removePoints(event);
      case 'signRoster':
        return this.#signRoster(event);
      case 'signMatch':
        return this.#signMatch(event);
      case 'timeout':
        return this.#timeout(event);
      case 'sub':
        return this.#sub(event);
      case 'fivePlayers':
        return this.#fivePlayers(event);
      case 'formation':
        return this.#formation(event);
      case 'note':
        return this.#note(event);
      case 'remark':
        return this.#remark(event);
      case 'sanction':
        return this.#sanction(event);
      case 'scout':
        return this.#scout(event);
      case 'planSub':
        return this.#planSub(event);
      case 'dropPlan':
        return this.#dropPlan(event);
      case 'endSet':
        return this.#endSet(event);
      case 'endSetEarly':
        return this.#endSetEarly(event);
      case 'confirmEnd':
        return this.#confirmEnd(event);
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
    if (this.decided) throw new DomainError(`Confirm the end of the ${this.decided.kind} first`);
    if (this.isLive) throw new DomainError('Finish the current set first');
    const number = this.nextSetNumber;
    if (!this.needsToss(number)) throw new DomainError(`There is no toss before set ${number}`);
    // A second toss before the set starts is a correction: the new outcome replaces the old one.
    const changed = Boolean(this.toss);
    if (changed) this.tosses = this.tosses.filter((t) => t !== this.toss);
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
      `${changed ? 'Toss changed' : 'Toss'}: ${this.#name(winner)} win. ${this.tossText(this.toss)}`,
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
    if (this.decided) throw new DomainError(`Confirm the end of the ${this.decided.kind} first`);
    if (this.isLive) throw new DomainError('Finish the current set first');
    if (this.needsToss(this.nextSetNumber) && !this.toss) throw new DomainError('Do the toss first');
    const lineups = event.lineups;
    if (!lineups) throw new DomainError('A lineup is needed');
    SIDES.forEach((side) => this.#assertLineup(side, lineups[side]));
    // A team must always have a captain on court: its captain in the lineup, or another player appointed.
    // Asked for every team the lineup form covers (it sends `gameCaptains` with those teams); older records do not.
    const appointed = event.gameCaptains ?? {};
    for (const side of SIDES) {
      if (!(side in appointed)) continue;
      this.#assertCaptain(side, lineups[side], appointed[side]);
    }
    this.pendingLineups = { home: [...lineups.home], away: [...lineups.away] };
    this.pendingCaptains = { home: appointed.home ?? null, away: appointed.away ?? null };
    this.#log(event, `Lineup set for set ${this.nextSetNumber}`);
  }

  /** The team captain on court, or `gameCaptain` (a player on court, not the libero) when the captain is not in `lineup`. */
  #assertCaptain(side, lineup, gameCaptain) {
    const team = this.match.team(side);
    if (team.captainId && lineup.includes(team.captainId)) return;
    const name = this.#name(side);
    if (!gameCaptain) throw new DomainError(`${name} must have a captain on court: put the captain in the lineup or appoint another player`);
    if (!lineup.includes(gameCaptain)) throw new DomainError(`${name}: the captain on court must be one of the six players on court`);
    if (team.player(gameCaptain)?.position === 'L') throw new DomainError(`${name}: a libero cannot be the captain`);
  }

  /** The captain on court for `side` in the running set: the team captain when playing, else the appointed player. */
  captainOnCourt(side) {
    const set = this.current;
    if (!set) return null;
    const lineup = set.lineups[side];
    const { captainId } = this.match.team(side);
    if (captainId && lineup.includes(captainId)) return captainId;
    const appointed = set.gameCaptains?.[side] ?? null;
    return appointed && lineup.includes(appointed) ? appointed : null;
  }

  /** The referee's first whistle: the match (or the next set) starts. */
  #startSet(event) {
    if (this.winner) throw new DomainError('The match is finished');
    if (this.decided) throw new DomainError(`Confirm the end of the ${this.decided.kind} first`);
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
      swapScore: null, // { home, away } at the moment they changed sides
      startedAt: event.t ?? null, // the referee's first whistle
      startLineups: { home: [...lineups.home], away: [...lineups.away] },
      lineups: { home: [...lineups.home], away: [...lineups.away] },
      timeouts: zero(),
      rotations: zero(),
      subs: zero(),
      locked: { home: [], away: [] }, // done for the set: swapped in and back out
      formations: { ...this.formation }, // what each team played, kept up to date while the set runs
      replacing: { home: {}, away: {} }, // on-court substitute id -> the player they replaced
      // appointed captains, used while the team captain is off court (the last ones stand until a new lineup appoints others)
      gameCaptains: Object.fromEntries(SIDES.map((side) => [side, this.pendingCaptains[side] ?? previous?.gameCaptains?.[side] ?? null])),
      winner: null,
    };
    this.sets.push(set);
    this.toss = null;
    this.pendingLineups = null;
    this.pendingCaptains = { home: null, away: null };
    if (this.clock.startedAt == null) this.clock.startedAt = event.t ?? null;
    this.#log(event, `Whistle: set ${set.number} starts, ${this.#name(serving)} serving`, set);
  }

  #point(event) {
    const set = this.#liveSet();
    // The scorer sends just `side`. The coach adds how it was won (`reason`) and who did it (`playerId`).
    const { side, reason = 'other', playerId = null } = event;
    this.#assertSide(side);
    if (!(reason in REASONS)) throw new DomainError(`Unknown point type "${reason}"`);
    if (reason === 'ace' && side !== set.serving) throw new DomainError('Only the serving team can score an ace');
    let player = null;
    let credit = null; // the team the player belongs to
    if (reason === 'ace' && playerId && playerId !== set.lineups[side][0]) {
      throw new DomainError('Only the serving player can score an ace');
    }
    if (playerId) {
      credit = reason === 'error' ? otherSide(side) : side;
      if (reason !== 'error' && !CREDITED_REASONS.has(reason)) throw new DomainError('That point type does not name a player');
      player = this.match.team(credit).player(playerId);
      if (!player) throw new DomainError('That player is not on the right team');
    }

    if (this.clock.startedAt == null) this.clock.startedAt = event.t ?? null;
    set.score[side] += 1;
    if (side !== set.serving) {
      // Side-out: the receiving team wins the rally, rotates and serves.
      set.serving = side;
      set.lineups[side] = rotate(set.lineups[side]);
      set.rotations[side] += 1;
      this.#ghostServes(set, event);
    }
    this.reasonTotals[side][reason] = (this.reasonTotals[side][reason] ?? 0) + 1;
    if (player) {
      const stat = this.#stat(player.id);
      if (reason === 'error') stat.errors += 1;
      else {
        stat[reason] += 1;
        stat.points += 1;
      }
    }
    const who = player ? ` · ${player.label}` : '';
    this.#log(event, reason === 'other' ? `${this.#name(side)} scores` : `${this.#name(side)}: ${REASONS[reason]}${who}`, set);
    this.#checkSetEnd(set, side, event);

    // Deciding set: the teams change sides when the first team reaches 8 points.
    if (
      !set.winner &&
      !set.swapped &&
      this.config.isDecidingSet(set.number) &&
      Math.max(set.score.home, set.score.away) >= SIDE_SWITCH_POINTS
    ) {
      set.swapped = true;
      set.swapScore = { home: set.score.home, away: set.score.away };
      this.#log({ ...event, type: 'swap' }, `Teams change sides. ${this.#name(this.leftSide)} now on the left`, set);
    }
  }

  /**
   * 5 player rule: a team whose ghost has just rotated into position 1 cannot serve. It loses the serve
   * without a point for the other team, which rotates and serves (and may find its own ghost there).
   */
  #ghostServes(set, event) {
    for (let guard = 0; guard < 12 && set.lineups[set.serving][0] === GHOST_ID; guard += 1) {
      const lost = set.serving;
      const gains = otherSide(lost);
      set.serving = gains;
      set.lineups[gains] = rotate(set.lineups[gains]);
      set.rotations[gains] += 1;
      this.#log({ ...event, type: 'ghostServe', side: lost }, `${this.#name(lost)}: the ghost is in position 1, serve lost (no point). ${this.#name(gains)} serve`, set);
    }
  }

  /**
   * 5 player rule: a player leaves for good (injury, say) and the team plays on with five. The ghost takes
   * position 6 and the players shuffle one position clockwise to make room (see `withGhost`).
   * `reason` is free text; `gameCaptain` is needed when the captain on court is the one who leaves.
   */
  #fivePlayers(event) {
    const set = this.#liveSet();
    const { side, outId, reason = '' } = event;
    this.#assertSide(side);
    if (!this.config.fivePlayerRule) throw new DomainError('The 5 player rule is not part of the rules of this match');
    const team = this.match.team(side);
    const lineup = set.lineups[side];
    if (lineup.includes(GHOST_ID)) throw new DomainError(`${team.name} already play with five players: a team cannot go below five`);
    if (!lineup.includes(outId) || !team.player(outId)) throw new DomainError('That player is not on court');
    const leaving = team.player(outId);
    const next = withGhost(lineup, outId);
    let newCaptain;
    if (this.captainOnCourt(side) === outId) {
      if (event.gameCaptain === undefined) throw new DomainError(`${leaving.label} is the captain on court: appoint another captain`);
      this.#assertCaptain(side, next, event.gameCaptain);
      newCaptain = event.gameCaptain;
    }
    set.lineups[side] = next;
    if (newCaptain !== undefined) set.gameCaptains[side] = newCaptain;
    this.out[side].add(outId);
    delete set.replacing[side][outId];
    this.plans[side] = this.plans[side].filter((p) => p.outId !== outId && p.inId !== outId);
    const text = `${this.#name(side)}: ${leaving.label} leaves${reason ? ` (${String(reason).trim()})` : ''}. Five players: the ghost takes position 6`;
    this.#log(event, text, set);
    const at = event.t ? clockTime(event.t) : '';
    this.log.push({ id: `${event.id}-remark`, type: 'remark', t: event.t ?? null, set: set.number, side, text: `${at ? `${at}, ` : ''}score ${set.score.home}–${set.score.away}: ${text}.`, score: `${set.score.home}–${set.score.away}` });
  }

  /** The coach or captain signs the roster they handed in. The latest signature of a team is the one kept. */
  #signRoster(event) {
    const { side, signature } = event;
    this.#assertSide(side);
    if (signature === null) {
      // the roster changed after it was signed: the signature no longer covers it
      if (this.current) throw new DomainError('The match has started: rosters can no longer be changed');
      this.rosterSignatures[side] = null;
      this.#log(event, `${this.#name(side)}: roster changed, signature cleared`, null);
      return;
    }
    if (typeof signature !== 'string' || !signature.startsWith('data:image/png;base64,') || signature.length > 80_000) {
      throw new DomainError('The signature must be a small drawing');
    }
    this.rosterSignatures[side] = signature;
    this.#log(event, `${this.#name(side)}: roster signed`, this.current);
  }

  /** One of the signatures after the match: the captains, the two referees and the scorer. Only once the match is over. */
  #signMatch(event) {
    const { signer, signature } = event;
    if (!(signer in MATCH_SIGNERS)) throw new DomainError(`Unknown signer "${signer}"`);
    if (!this.winner) throw new DomainError('The scoresheet is signed once the match is over');
    if (typeof signature !== 'string' || !signature.startsWith('data:image/png;base64,') || signature.length > 80_000) {
      throw new DomainError('The signature must be a small drawing');
    }
    this.matchSignatures[signer] = signature;
    this.#log({ ...event, side: null }, `${MATCH_SIGNERS[signer]} signed the scoresheet`, this.current);
  }

  /**
   * Take points off one team's score, for a fault found later (a rotation fault, say): only that
   * team's points go, the other team keeps theirs. The rotation, serve and lineups stay as they are.
   */
  #removePoints(event) {
    const set = this.#liveSet();
    const { side, count, reason = 'rotation', note = '' } = event;
    this.#assertSide(side);
    if (!Number.isInteger(count) || count < 1) throw new DomainError('Choose how many points to remove');
    if (count > set.score[side]) throw new DomainError(`${this.#name(side)} have only ${set.score[side]} points in this set`);
    if (reason === 'other' && !String(note).trim()) throw new DomainError('Say why the points are removed');
    set.score[side] -= count;
    const why = reason === 'rotation' ? 'rotation fault' : String(note).trim() || 'other reason';
    this.#log({ ...event, type: 'pointsRemoved' }, `${this.#name(side)}: ${count} point${count > 1 ? 's' : ''} removed (${why})`, set);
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
    if (outId === GHOST_ID) throw new DomainError('No one can replace the ghost: the team plays with five players');
    if (!team.player(inId) || inId === GHOST_ID || lineup.includes(inId) || this.out[side].has(inId)) {
      throw new DomainError('Choose a player from the bench');
    }
    for (const id of [outId, inId]) {
      if (this.isLocked(side, id)) {
        throw new DomainError(`${team.player(id).label} has already been swapped this set and cannot be substituted again`);
      }
    }
    const marks = set.replacing[side];
    if (marks[outId] && marks[outId] !== inId) {
      throw new DomainError(`${team.player(outId).label} can only be replaced by ${team.player(marks[outId]).label}`);
    }
    if (!marks[outId]) {
      const partner = Object.entries(marks).find(([, original]) => original === inId);
      if (partner) {
        throw new DomainError(`${team.player(inId).label} can only return for ${team.player(partner[0]).label}`);
      }
    }
    // The captain on court is leaving: the team needs a captain on court again. The forms always say who
    // (`gameCaptain`); older records without it make the incoming player captain, unless a libero.
    // The team captain coming back on court needs no appointment: he is the captain again.
    const leavingCaptain = this.captainOnCourt(side) === outId && inId !== team.captainId;
    let newCaptain = null;
    if (leavingCaptain) {
      if (event.gameCaptain !== undefined) {
        this.#assertCaptain(side, lineup.map((id) => (id === outId ? inId : id)), event.gameCaptain);
        newCaptain = event.gameCaptain;
      } else if (team.player(inId)?.position !== 'L') newCaptain = inId;
    }
    lineup[index] = inId;
    if (leavingCaptain) set.gameCaptains[side] = newCaptain;
    set.subs[side] += 1;
    if (marks[outId]) {
      // the pair has swapped back: neither plays any further part in substitutions this set
      delete marks[outId];
      set.locked[side].push(outId, inId);
      this.plans[side] = this.plans[side].filter((p) => ![outId, inId].some((id) => p.outId === id || p.inId === id));
    } else {
      marks[inId] = outId;
    }
    if (event.planId) this.plans[side] = this.plans[side].filter((p) => p.id !== event.planId);
    this.#log(
      event,
      `${this.#name(side)}: ${team.player(inId).label} replaces ${team.player(outId).label}`,
      set,
    );
  }

  /** Free note. Optionally about one player (`side` + `playerId`), e.g. an opposing hitter. */
  /** Note the system of play a team uses; allowed any time before the match ends. */
  #formation(event) {
    const { side, formation } = event;
    if (!SIDES.includes(side)) throw new DomainError('Choose a team');
    if (!(formation in FORMATIONS)) throw new DomainError(`Unknown formation "${formation}"`);
    if (this.winner) throw new DomainError('The match is finished');
    this.formation[side] = formation;
    if (this.isLive) this.current.formations[side] = formation;
    this.#log(event, `${this.#name(side)} formation: ${FORMATIONS[formation]}`, this.current ?? null);
  }

  #note(event) {
    const player = event.playerId ? this.match.team(event.side)?.player(event.playerId) : null;
    const about = player ? ` (${this.#name(event.side)} ${player.label})` : '';
    this.#log({ ...event, side: player ? event.side : null }, `Note${about}: ${event.text}`, this.current);
  }

  /** A remark about the match (a delay, a protest, a ball change...): kept with the set it was made in, shown in the recaps and on the scoresheet. */
  #remark(event) {
    const text = String(event.text ?? '').trim();
    if (!text) throw new DomainError('Write the remark first');
    if (text.length > 500) throw new DomainError('A remark can have at most 500 characters');
    this.#log({ ...event, text, side: null }, text, this.current);
  }

  /**
   * A yellow card, a red card, or both, to a player or to the coach of a team. It is kept as a remark with
   * the time, the set, the score, who it was for and why.
   */
  #sanction(event) {
    const { kind, side, playerId = null } = event;
    const reason = String(event.reason ?? '').trim();
    if (!(kind in SANCTIONS)) throw new DomainError('Choose the card');
    const rule = SANCTION_RULES[kind];
    this.#assertSide(side);
    const player = playerId ? this.match.team(side).player(playerId) : null;
    if (playerId && !player) throw new DomainError('That player is not on that team');
    if (!reason) throw new DomainError('Say why the card is given');
    if (reason.length > 300) throw new DomainError('The reason can have at most 300 characters');
    const set = this.current;
    const at = clockTime(event.t ?? null);
    const who = player ? `${this.#name(side)} ${player.label} (player)` : `${this.#name(side)} coach`;
    const score = set ? `score ${this.#name('home')} ${set.score.home}–${set.score.away} ${this.#name('away')}` : 'before the match';
    this.log.push({
      id: event.id,
      type: 'remark',
      t: event.t ?? null,
      set: set?.number ?? 0,
      side,
      card: kind, // which card, so the log can draw it
      short: `${SANCTIONS[kind]} for ${this.#name(side)} ${player ? `player ${player.label}` : 'coach'}`,
      text: `${SANCTIONS[kind]} (${rule.term}, ${rule.sanction ? 'sanction' : 'no sanction'}): ${who}. ${reason}. Effect: ${rule.effect}${rule.sanction ? ' (noted only: nothing is changed in the score, serve or lineup)' : ''}. ${[at ? `At ${at}` : '', set ? `set ${set.number}` : '', score].filter(Boolean).join(', ')}.`,
      score: set ? `${set.score.home}–${set.score.away}` : '',
    });
  }

  /**
   * What spectators follow besides the points: timeouts, substitutions, cards and remarks, oldest first,
   * each with the set and the score when it happened. Of one set when `setNumber` is given.
   */
  incidents(setNumber = null) {
    return this.log
      .filter((e) => ['timeout', 'sub', 'remark'].includes(e.type) && e.set > 0 && (setNumber === null || e.set === setNumber))
      .map((e) => ({ id: e.id, type: e.type, set: e.set, score: e.score, t: e.t, side: e.side, text: e.short ?? (e.type === 'remark' ? `Remark: ${e.text}` : e.text) }));
  }

  /** The remarks made so far, oldest first; of one set when `setNumber` is given. */
  remarks(setNumber = null) {
    return this.log.filter((e) => e.type === 'remark' && (setNumber === null || e.set === setNumber));
  }

  /**
   * Coach scouting mark: one touch by one player at one of five levels (-2 to +2, see LEVELS). Never changes the score.
   * Records from before the five levels carry `grade` 0 to 3, which is mapped onto the new scale.
   */
  #scout(event) {
    const set = this.current;
    if (!set) throw new DomainError('Start a set first');
    const { side, playerId, skill } = event;
    this.#assertSide(side);
    const player = this.match.team(side).player(playerId);
    if (!player) throw new DomainError('That player is not on this team');
    if (!(skill in SKILLS)) throw new DomainError(`Unknown skill "${skill}"`);
    let level = event.level;
    if (level === undefined && event.grade !== undefined) {
      if (!Number.isInteger(event.grade) || event.grade < 0 || event.grade > 3) throw new DomainError('Grade must be 0 to 3');
      level = LEGACY_GRADE_LEVEL[event.grade];
    }
    if (!Number.isInteger(level) || level < -2 || level > 2) throw new DomainError('The level must be -2, -1, 0, +1 or +2');
    const info = LEVELS.find((l) => l.value === level);
    this.scouting.push({ id: event.id, set: set.number, side, playerId, skill, level });
    if (skill === 'serve' && side === set.serving) this.#serveScouted = true;
    this.#log(event, `${this.#name(side)}: ${SKILLS[skill]} ${info.symbol} (${info.name}) · ${player.label}`, set);
  }

  /** Queue a substitution to make later with one tap. */
  #planSub(event) {
    const { side, outId, inId } = event;
    this.#assertSide(side);
    const team = this.match.team(side);
    if (!team.player(outId) || !team.player(inId) || outId === inId) {
      throw new DomainError('Choose two different players from this team');
    }
    if (this.isLocked(side, outId) || this.isLocked(side, inId)) {
      throw new DomainError('That player has already been swapped this set');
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
  /** True while the live set is running and one more point would win it for `side`. */
  needsOnePoint(side) {
    const set = this.current;
    if (!set || !this.isLive || set.winner || !this.config.isAutomatic) return false;
    const target = this.config.targetFor(set.number);
    const cap = this.config.capFor(set.number);
    const next = set.score[side] + 1;
    const theirs = set.score[otherSide(side)];
    return (cap !== null && next >= cap) || (next >= target && next - theirs >= this.config.winBy);
  }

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
    const needed = this.config.setsToWin;
    const deciding = needed !== null && this.setsWon[side] + 1 >= needed;
    if (this.#confirmsSets) {
      // Won on the court, but not recorded until the scorer confirms it.
      this.decided = { kind: deciding ? 'match' : 'set', set: set.number, side, t: event.t ?? null };
      return;
    }
    this.#completeSet(set, side, event.t ?? null, event);
    if (!deciding) return;
    if (this.#needsConfirmation) this.decided = { kind: 'match', set: set.number, side, t: event.t ?? null }; // the scorer ends the match
    else {
      this.winner = side;
      this.clock.endedAt = event.t ?? null;
    }
  }

  /** Record a set as won: its winner, end time, the sets tally and the log line. */
  #completeSet(set, side, t, event) {
    set.winner = side;
    set.endedAt = t;
    this.setsWon[side] += 1;
    const result = `${set.score.home}–${set.score.away}`;
    this.log.push({
      id: event.id,
      type: 'setEnd',
      t: event.t ?? null,
      set: set.number,
      side,
      text: `Set ${set.number} to ${this.#name(side)} (${result})`,
      score: result,
    });
  }

  /** The scorer's record on automatic rules closes each set only when the scorer confirms it. */
  get #confirmsSets() {
    return this.match.meta?.confirmSets === true && this.config.isAutomatic;
  }

  /** The scorer's record on automatic rules ends the match only when the scorer confirms it. */
  get #needsConfirmation() {
    return this.match.meta?.confirmEnd === true && this.config.isAutomatic;
  }

  /** The scorer confirms what the last point decided: the set (recorded now) or the whole match. */
  #confirmEnd(event) {
    if (!this.decided) throw new DomainError('There is nothing to confirm');
    const { kind, side, t, set: number } = this.decided;
    const set = this.sets.find((x) => x.number === number);
    if (!set.winner) this.#completeSet(set, side, t, event); // the set ends at the last point awarded
    this.decided = null;
    if (kind !== 'match') return;
    this.winner = side;
    this.clock.endedAt = t;
    const { home, away } = this.setsWon;
    this.log.push({
      id: `${event.id}-match`,
      type: 'matchEnd',
      t: event.t ?? null,
      set: number,
      side,
      text: `Match to ${this.#name(side)} (${home}–${away} in sets), confirmed`,
      score: `${home}–${away}`,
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

  /**
   * The set is stopped before it is won on the court: a team forfeits, the venue is not safe, or another reason.
   * It is closed at once (no confirmation) and awarded to `awardedTo`, the score kept as played. `endMatch` ends the
   * match with it; the match then goes to the team with more sets, or to `matchWinner` when the sets are level.
   */
  #endSetEarly(event) {
    const set = this.#liveSet();
    if (this.decided) throw new DomainError(`Confirm the end of the ${this.decided.kind} first`);
    const { reason, note = '', awardedTo, endMatch = false } = event;
    if (!(reason in EARLY_REASONS)) throw new DomainError('Choose why the set ends early');
    this.#assertSide(awardedTo);
    const detail = String(note ?? '').trim();
    if (reason === 'other' && !detail) throw new DomainError('Say why the set ends early');
    // what the sets tally will be, to settle the match before anything changes
    const tally = { ...this.setsWon, [awardedTo]: this.setsWon[awardedTo] + 1 };
    const needed = this.config.setsToWin;
    const wonOutright = needed !== null && tally[awardedTo] >= needed;
    let winner = null;
    if (wonOutright) winner = awardedTo;
    else if (endMatch) {
      winner = tally.home === tally.away ? event.matchWinner : tally.home > tally.away ? 'home' : 'away';
      if (!winner) throw new DomainError('The sets are level: choose who wins the match');
      this.#assertSide(winner);
    }
    const t = event.t ?? null;
    this.#completeSet(set, awardedTo, t, event);
    set.early = { reason, note: detail };
    const why = `${EARLY_REASONS[reason]}${detail ? `: ${detail}` : ''}`;
    this.log.push({ id: `${event.id}-early`, type: 'setEndedEarly', t, set: set.number, side: awardedTo, text: `Set ${set.number} ended early (${why})`, score: `${set.score.home}–${set.score.away}` });
    // an early end is always a remark too: when it happened, the score, why, and what it meant for the set and the match
    const at = clockTime(t);
    const score = `${this.#name('home')} ${set.score.home}–${set.score.away} ${this.#name('away')}`;
    const outcome = `Set awarded to ${this.#name(awardedTo)}.${winner ? ` ${this.#name(winner)} win the match${endMatch && !wonOutright ? ' (match ended early too)' : ''}.` : ''}`;
    this.log.push({ id: `${event.id}-remark`, type: 'remark', t, set: set.number, side: null, text: `Ended early${at ? ` at ${at}` : ''}, score ${score} (${why}). ${outcome}`, score: `${set.score.home}–${set.score.away}` });
    if (!winner) return;
    this.winner = winner;
    this.clock.endedAt = t;
    const early = endMatch && !wonOutright;
    this.log.push({
      id: `${event.id}-match`,
      type: 'matchEnd',
      t,
      set: set.number,
      side: winner,
      text: `Match to ${this.#name(winner)} (${tally.home}–${tally.away} in sets)${early ? ', ended early' : ''}`,
      score: `${tally.home}–${tally.away}`,
    });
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
      t: event.t ?? null,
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
    if (lineup.includes(GHOST_ID)) {
      // five players: the ghost starts in position 6, and only where the rules allow it
      if (!this.config.fivePlayerRule) throw new DomainError('The 5 player rule is not part of the rules of this match');
      if (lineup[5] !== GHOST_ID) throw new DomainError(`${team.name}: with five players the ghost takes position 6`);
    }
    const gone = lineup.find((id) => this.out[side].has(id));
    if (gone) throw new DomainError(`${team.player(gone).label} has left the match and cannot play`);
  }

  #name(side) {
    return this.match.team(side).name;
  }

  #log(event, text, set) {
    this.log.push({
      id: event.id,
      t: event.t ?? null,
      type: event.type,
      set: set?.number ?? 0,
      side: event.side ?? null,
      text,
      score: set ? `${set.score.home}–${set.score.away}` : '',
    });
  }
}
