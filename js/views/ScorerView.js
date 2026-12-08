import { h } from '../core/dom.js';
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

  tabs() {
    return [
      { id: 'court', label: 'Court' },
      { id: 'log', label: 'Log' },
    ];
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
      h('p', { class: 'text-xs text-muted text-center' }, 'To substitute, tap a player on the Court tab.'),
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
