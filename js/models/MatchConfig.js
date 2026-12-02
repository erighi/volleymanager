import { DomainError } from './errors.js';

/** The rules a match is played under. Defaults are indoor FIVB rules. */
export class MatchConfig {
  constructor({
    bestOf = 5,
    setPoints = 25,
    decidingSetPoints = 15,
    winBy = 2,
    timeoutsPerSet = 2,
    subsPerSet = 6,
  } = {}) {
    if (![1, 3, 5].includes(Number(bestOf))) throw new DomainError('Best of must be 1, 3 or 5');
    if (Number(setPoints) < 5) throw new DomainError('A set needs at least 5 points');
    this.bestOf = Number(bestOf);
    this.setPoints = Number(setPoints);
    this.decidingSetPoints = Number(decidingSetPoints);
    this.winBy = Number(winBy);
    this.timeoutsPerSet = Number(timeoutsPerSet);
    this.subsPerSet = Number(subsPerSet);
  }

  get setsToWin() {
    return Math.ceil(this.bestOf / 2);
  }

  targetFor(setNumber) {
    return this.bestOf > 1 && setNumber === this.bestOf ? this.decidingSetPoints : this.setPoints;
  }

  toJSON() {
    return {
      bestOf: this.bestOf,
      setPoints: this.setPoints,
      decidingSetPoints: this.decidingSetPoints,
      winBy: this.winBy,
      timeoutsPerSet: this.timeoutsPerSet,
      subsPerSet: this.subsPerSet,
    };
  }

  static fromJSON(json) {
    return new MatchConfig(json ?? {});
  }
}
