import { EventEmitter } from '../core/EventEmitter.js';
import { Player } from '../models/Player.js';
import { DomainError } from '../models/errors.js';
import { Team } from '../models/Team.js';
import { SIDES } from '../models/constants.js';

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

  /** A team wins the rally. The coach also says how (`reason`) and who did it (`playerId`); the scorer never does. */
  score(side, reason = 'other', playerId = null) {
    return this.#commit(() => this.match.record('point', { side, ...(reason === 'other' ? {} : { reason, ...(playerId ? { playerId } : {}) }) }));
  }

  /** Note the formation a team plays: '5-1', '4-2', '6-2' or 'none'. */
  setFormation(side, formation) {
    return this.#commit(() => this.match.record('formation', { side, formation }));
  }

  timeout(side) {
    return this.#commit(() => this.match.record('timeout', { side }));
  }

  /** `planId` marks the substitution as the execution of a queued plan. */
  substitute(side, outId, inId, planId = null, gameCaptain = undefined) {
    return this.#commit(() =>
      this.match.record('sub', { side, outId, inId, ...(planId ? { planId } : {}), ...(gameCaptain !== undefined ? { gameCaptain } : {}) }),
    );
  }

  /** Coach: one touch at a level, -2 (failure) to +2 (perfect). */
  scout(side, playerId, skill, level) {
    return this.#commit(() => this.match.record('scout', { side, playerId, skill, level }));
  }

  planSub(side, outId, inId) {
    return this.#commit(() => this.match.record('planSub', { side, outId, inId }));
  }

  dropPlan(side, planId) {
    return this.#commit(() => this.match.record('dropPlan', { side, planId }));
  }

  /** Coach: which side is "us". Saved with the coach's record, not an event. */
  setMySide(side) {
    return this.#commit(() => this.match.setMySide(side));
  }

  /** Open rules only: close the current set (the leader wins it). */
  endSet() {
    return this.#commit(() => this.match.record('endSet'));
  }

  /**
   * Stop the live set before it is won on the court (forfeit, safety, other): awarded to `awardedTo`,
   * with the match ended too when `endMatch` is set (`matchWinner` settles level sets).
   */
  endSetEarly({ reason, note = '', awardedTo, endMatch = false, matchWinner = undefined }) {
    return this.#commit(() => this.match.record('endSetEarly', { reason, note, awardedTo, endMatch, ...(matchWinner ? { matchWinner } : {}) }));
  }

  /**
   * Change a team's roster until the match starts. `entries` are the rows of the roster editor
   * ({ id?, number, name, position, captain }). A roster that changed after it was signed loses its signature.
   */
  updateRoster(side, entries) {
    return this.#commit(
      () => {
        Team.checkRoster(entries);
        Team.checkMatchRoster(entries);
        const players = entries.map((e) => new Player({ id: e.id ?? undefined, number: e.number, name: e.name, position: e.position }));
        const captainId = players[entries.findIndex((e) => e.captain)].id;
        const changed = this.match.replaceRoster(side, players, captainId);
        if (changed && this.match.state.rosterSignatures[side]) this.match.record('signRoster', { side, signature: null });
      },
      { info: true },
    );
  }

  /** The coach or captain of `side` signs the roster they handed in (`signature` is a PNG data URL). */
  signRoster(side, signature) {
    return this.#commit(() => this.match.record('signRoster', { side, signature }));
  }

  /** After the match: a captain, a referee or the scorer signs the scoresheet (`signer` is a key of MATCH_SIGNERS). */
  signMatch(signer, signature) {
    return this.#commit(() => this.match.record('signMatch', { signer, signature }));
  }

  /** Remove `count` of one team's points in the live set (a rotation fault found later); the other team's points stay. */
  removePoints({ side, count, reason = 'rotation', note = '' }) {
    return this.#commit(() => this.match.record('removePoints', { side, count, reason, ...(note ? { note } : {}) }));
  }

  /** 5 player rule: `outId` leaves for good, the team plays on with five and a ghost in position 6. */
  fivePlayers({ side, outId, reason = '', gameCaptain = undefined }) {
    return this.#commit(() => this.match.record('fivePlayers', { side, outId, ...(reason ? { reason } : {}), ...(gameCaptain !== undefined ? { gameCaptain } : {}) }));
  }

  /** Close the match between sets (the side with more sets wins). */
  endMatch() {
    return this.#commit(() => this.match.record('endMatch'));
  }

  /** The scorer confirms the decided result: the match ends (its end time is the last point). */
  confirmEnd() {
    return this.#commit(() => this.match.record('confirmEnd'));
  }

  /** A remark about the match, kept in the recaps and on the scoresheet. */
  remark(text) {
    return this.#commit(() => this.match.record('remark', { text }));
  }

  /** A yellow card, red card or both, for a player (`playerId`) or the coach (no `playerId`) of `side`, with the reason. */
  sanction({ kind, side, playerId = null, reason }) {
    return this.#commit(() => this.match.record('sanction', { kind, side, reason, ...(playerId ? { playerId } : {}) }));
  }

  /** `about` optionally ties the note to one player: { side, playerId }. */
  note(text, about = {}) {
    const trimmed = String(text).trim();
    if (!trimmed) return false;
    return this.#commit(() => this.match.record('note', { text: trimmed, ...about }));
  }

  /** The toss: who won it, who serves first and which team starts on the left. */
  toss(winner, serving, left) {
    return this.#commit(() => {
      // Nothing starts with a short roster: the rosters are entered first (there are no filler players)
      for (const side of SIDES) {
        const team = this.match.team(side);
        if (team.players.filter((p) => p.position !== 'L').length < 6) throw new DomainError(`${team.name} needs at least 6 players besides the liberos: add the roster first`);
      }
      this.match.record('toss', { winner, serving, left });
    });
  }

  /**
   * Confirm who starts where in the coming set. `lineups` is {home:[ids], away:[ids]}; `gameCaptains` names, for each
   * team asked, the player appointed captain on court (null when the team captain is in the lineup).
   */
  lineup(lineups, gameCaptains = undefined) {
    return this.#commit(() => {
      this.#checkNoLiberos(lineups);
      return this.match.record('lineup', { lineups, ...(gameCaptains ? { gameCaptains } : {}) });
    });
  }

  /**
   * The referee's first whistle: the match, or the next set, starts. Uses the confirmed
   * lineups; `lineups` only overrides them. Who serves first comes from the toss, or alternates.
   */
  startSet(lineups) {
    return this.#commit(() => {
      if (lineups) this.#checkNoLiberos(lineups);
      return this.match.record('startSet', lineups ? { lineups } : {});
    });
  }

  /** New lineups only: a libero cannot start a set. (Stored events are replayed as they were.) */
  #checkNoLiberos(lineups) {
    for (const [side, ids] of Object.entries(lineups)) this.match.team(side).checkLineup(ids);
  }

  undo() {
    return this.#commit(() => this.match.undo());
  }

  /** Date, venue, referee. Shared info: saved for every role, not just this record. */
  updateDetails(details) {
    return this.#commit(
      () => {
        this.match.details = details;
      },
      { info: true },
    );
  }

  /** Pull the latest saved copy (another tab may have changed it). */
  reload() {
    const fresh = this.repository.get(this.match.id);
    if (fresh) this.match = fresh;
    this.emit('change');
  }

  #commit(action, { info = false } = {}) {
    try {
      action();
      if (info) this.repository.saveInfo(this.match);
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
