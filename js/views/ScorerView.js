import { h } from '../core/dom.js';
import { SignaturePad } from '../components/SignaturePad.js';
import { SubstitutionDialog } from '../ui/dialogs.js';
import { TimeoutTimer } from '../ui/TimeoutTimer.js';
import { MatchView } from './MatchView.js';

/**
 * Fast, thumb-friendly point entry. The scorer records that a team won the rally and
 * nothing about how: no players to tap, no point types. (Who scored and how is the
 * coach's business.)
 */
export class ScorerView extends MatchView {
  get hasMatchRecap() {
    return true;
  }

  /** The courts sit under the scoreboard, so the only tab left is the log. */
  get courtsUnderScore() {
    return true;
  }

  tabs() {
    return [{ id: 'log', label: 'Log' }];
  }

  /** The scorer sits courtside: teams appear left and right as they are on court, and swap when they do. */
  sidesOnScreen() {
    const { leftSide, rightSide } = this.match.state;
    return [leftSide, rightSide];
  }

  courtSideLabel(side) {
    return side === this.match.state.leftSide ? 'Left court' : 'Right court';
  }

  /** Tap a player on court to substitute them: the same gesture as the coach's. */
  onCourtSelect() {
    return (side, playerId) => SubstitutionDialog.open(this.controller, side, playerId);
  }

  /** A timeout starts a 30 second countdown that flashes for its last 5 seconds. */
  onTimeout(side) {
    TimeoutTimer.start(side, this.match.team(side).name);
  }

  resigning = new Set(); // signers whose signature is being redone

  /** A signature box: the saved signature with "Sign again", or a pad to sign on. */
  #signer(key, label, signed, save, sideClass = '') {
    const redo = this.resigning.has(key);
    return h(
      'div',
      { class: `${sideClass} flex col gap-2`, 'aria-label': label },
      h('span', { class: 'text-sm bold text-side' }, label),
      signed && !redo
        ? h(
            'div',
            { class: 'flex items-center gap-3' },
            h('img', { class: 'signature-image', src: signed, alt: `${label} signature` }),
            h('button', { class: 'btn btn-sm', type: 'button', onClick: () => (this.resigning.add(key), this.refresh()) }, 'Sign again'),
          )
        : new SignaturePad({ label, onSave: (png) => (this.resigning.delete(key), save(png)) }).render(),
    );
  }

  /** The coach or captain of each team signs the roster they handed in; it is printed under the roster on the scoresheet. */
  rosterSignatures() {
    const { state } = this.match;
    const roster = h(
      'section',
      { class: 'card flex col gap-3', 'aria-label': 'Roster signatures' },
      h('h2', { class: 'text-sm upper text-muted bold' }, 'Roster signatures'),
      this.sidesOnScreen().map((side) =>
        this.#signer(`roster-${side}`, `${this.match.team(side).name}: coach or captain`, state.rosterSignatures[side], (png) => this.controller.signRoster(side, png), `side-${side}`),
      ),
    );
    if (!state.winner) return roster;
    // once the match is over the scoresheet is signed too
    const slots = [
      ['captainHome', `${this.match.team('home').name}: captain`],
      ['captainAway', `${this.match.team('away').name}: captain`],
      ['referee1', '1st Referee'],
      ['referee2', '2nd Referee'],
      ['scorer', 'Scorer'],
    ];
    return h(
      'div',
      { class: 'flex col gap-4' },
      h(
        'section',
        { class: 'card flex col gap-3', 'aria-label': 'Signatures after match' },
        h('h2', { class: 'text-sm upper text-muted bold' }, 'Signatures after match'),
        slots.map(([key, label]) => this.#signer(`match-${key}`, label, state.matchSignatures[key], (png) => this.controller.signMatch(key, png))),
      ),
      roster,
    );
  }

  controls() {
    const { state } = this.match;
    return h(
      'section',
      { class: 'flex col gap-3', 'aria-label': 'Scoring' },
      h(
        'div',
        { class: 'grid cols-2 gap-3' },
        this.sidesOnScreen().map((side) =>
          h(
            'div',
            { class: `side-${side} flex col gap-2` },
            h(
              'button',
              {
                class: 'btn btn-side btn-lg',
                disabled: !state.isLive,
                onClick: () => this.controller.score(side),
              },
              `+1 ${this.match.team(side).name}`,
            ),
            this.timeoutButton(side, 'btn-sm'),
          ),
        ),
      ),
      h('p', { class: 'text-xs text-muted text-center' }, 'To substitute, tap a player on the court.'),
      this.#manualControls(),
      h(
        'button',
        { class: 'btn btn-danger', onClick: () => this.controller.undo() },
        'Undo last action',
      ),
    );
  }

  /** Open rules have no automatic ending, so the scorer closes sets and the match. */
  #manualControls() {
    const { state, config } = this.match;
    if (config.isAutomatic) return null;
    return h(
      'div',
      { class: 'grid cols-2 gap-3' },
      h(
        'button',
        { class: 'btn', disabled: !state.isLive, onClick: () => this.controller.endSet() },
        'End set',
      ),
      h(
        'button',
        {
          class: 'btn',
          disabled: state.status !== 'between_sets',
          onClick: () => confirm('End the match now?') && this.controller.endMatch(),
        },
        'End match',
      ),
    );
  }
}
