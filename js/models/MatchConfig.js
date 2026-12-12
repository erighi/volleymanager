import { DomainError } from './errors.js';

/** '' / undefined / null -> null, otherwise a number (NaN is caught by validation). */
const num = (value) => (value === '' || value == null ? null : Number(value));

function integer(value, label, { min = 0, max = Infinity } = {}) {
  if (value === null) return null;
  if (!Number.isInteger(value) || value < min || value > max) {
    const range = max === Infinity ? `at least ${min}` : `between ${min} and ${max}`;
    throw new DomainError(`${label} must be a whole number ${range}`);
  }
  return value;
}

/**
 * The rules a match is played under. `null` always means "no limit / not set":
 *
 *   bestOf          number of sets, best of N (odd). null = open, any number of sets
 *   setPoints       points to win a set. null = open: the scorer ends sets by hand
 *   setCap          hard cap, e.g. 21 capped to 23: reaching 23 wins even without a 2-point lead
 *   tieBreakPoints  points to win the deciding set. null = same as setPoints
 *   tieBreakCap     cap for the deciding set
 *   timeLimitMin    match clock limit in minutes (clock starts at the first whistle)
 *   timeoutsPerSet  per team per set. null = unlimited
 *   subsPerSet      per team per set. null = unlimited
 *   fivePlayerRule  a team may play with five players and a ghost in position 6 (see GHOST_ID)
 *   mvp             switch stored for later; it changes no behaviour yet
 */
export class MatchConfig {
  constructor({
    name = 'Custom',
    bestOf = 5,
    setPoints = 25,
    setCap = null,
    tieBreakPoints,
    decidingSetPoints, // legacy name for tieBreakPoints (matches saved by earlier versions)
    tieBreakCap = null,
    winBy = 2,
    timeLimitMin = null,
    timeoutsPerSet = 2,
    subsPerSet = 6,
    fivePlayerRule = false,
    mvp = false,
  } = {}) {
    this.name = String(name ?? '').trim() || 'Custom';

    this.bestOf = integer(num(bestOf), 'Number of sets', { min: 1, max: 7 });
    if (this.bestOf !== null && this.bestOf % 2 === 0) {
      throw new DomainError('Number of sets must be odd (best of 1, 3, 5 or 7)');
    }

    this.setPoints = integer(num(setPoints), 'Points to win', { min: 5 });
    this.setCap = integer(num(setCap), 'Cap', { min: 1 });
    if (this.setCap !== null && (this.setPoints === null || this.setCap <= this.setPoints)) {
      throw new DomainError('The cap must be higher than the points to win');
    }

    // undefined -> legacy name -> FIVB default; an explicit null/'' means "same as set points".
    const tieBreakRaw =
      tieBreakPoints !== undefined ? tieBreakPoints : decidingSetPoints !== undefined ? decidingSetPoints : 15;
    this.tieBreakPoints =
      this.setPoints === null
        ? null
        : integer(num(tieBreakRaw) ?? this.setPoints, 'Tie-break points', { min: 5 });
    this.tieBreakCap = integer(num(tieBreakCap), 'Tie-break cap', { min: 1 });
    if (this.tieBreakCap !== null && (this.tieBreakPoints === null || this.tieBreakCap <= this.tieBreakPoints)) {
      throw new DomainError('The tie-break cap must be higher than the tie-break points');
    }

    this.winBy = integer(num(winBy), 'Win by', { min: 1, max: 2 }) ?? 2;
    this.timeLimitMin = integer(num(timeLimitMin), 'Time limit', { min: 1 });
    this.timeoutsPerSet = integer(num(timeoutsPerSet), 'Timeouts', { min: 0 });
    this.subsPerSet = integer(num(subsPerSet), 'Substitutions', { min: 0 });
    this.fivePlayerRule = Boolean(fivePlayerRule);
    this.mvp = Boolean(mvp);
  }

  /** False for open rules: nothing ends a set unless the scorer says so. */
  get isAutomatic() {
    return this.setPoints !== null;
  }

  get setsToWin() {
    return this.bestOf === null ? null : Math.ceil(this.bestOf / 2);
  }

  get timeLimitMs() {
    return this.timeLimitMin === null ? null : this.timeLimitMin * 60_000;
  }

  isDecidingSet(setNumber) {
    return this.bestOf !== null && this.bestOf > 1 && setNumber === this.bestOf;
  }

  targetFor(setNumber) {
    return this.isDecidingSet(setNumber) ? this.tieBreakPoints : this.setPoints;
  }

  capFor(setNumber) {
    return this.isDecidingSet(setNumber) ? this.tieBreakCap : this.setCap;
  }

  /** One line for lists and pickers, e.g. "Best of 3 · 21 pts (cap 23) · 50 min · 2 timeouts · 6 subs". */
  summary() {
    const parts = [];
    parts.push(this.bestOf === null ? 'Open sets' : this.bestOf === 1 ? 'Single set' : `Best of ${this.bestOf}`);
    parts.push(
      this.setPoints === null
        ? 'no point limit'
        : `${this.setPoints} pts${this.setCap ? ` (cap ${this.setCap})` : ''}`,
    );
    if (this.setPoints !== null && this.bestOf > 1 && (this.tieBreakPoints !== this.setPoints || this.tieBreakCap !== this.setCap)) {
      parts.push(`tie-break ${this.tieBreakPoints}${this.tieBreakCap ? ` (cap ${this.tieBreakCap})` : ''}`);
    }
    if (this.timeLimitMin !== null) parts.push(`${this.timeLimitMin} min`);
    parts.push(this.timeoutsPerSet === null ? 'unlimited timeouts' : `${this.timeoutsPerSet} timeouts`);
    parts.push(this.subsPerSet === null ? 'unlimited subs' : `${this.subsPerSet} subs`);
    return parts.join(' · ');
  }

  toJSON() {
    return {
      name: this.name,
      bestOf: this.bestOf,
      setPoints: this.setPoints,
      setCap: this.setCap,
      tieBreakPoints: this.tieBreakPoints,
      tieBreakCap: this.tieBreakCap,
      winBy: this.winBy,
      timeLimitMin: this.timeLimitMin,
      timeoutsPerSet: this.timeoutsPerSet,
      subsPerSet: this.subsPerSet,
      fivePlayerRule: this.fivePlayerRule,
      mvp: this.mvp,
    };
  }

  static fromJSON(json) {
    return new MatchConfig(json ?? {});
  }
}
