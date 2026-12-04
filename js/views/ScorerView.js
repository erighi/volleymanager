import { h } from '../core/dom.js';
import { ScorerSubPicker } from '../ui/dialogs.js';
import { MatchView } from './MatchView.js';

/**
 * Fast, thumb-friendly point entry. The scorer records that a team won the rally and
 * nothing about how: no players to tap, no point types. (Who scored and how is the
 * coach's business.)
 */
export class ScorerView extends MatchView {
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
            h(
              'div',
              { class: 'flex gap-2' },
              this.timeoutButton(side, 'btn-sm grow'),
              h(
                'button',
                {
                  class: 'btn btn-sm',
                  disabled: !state.isLive,
                  onClick: () => ScorerSubPicker.open(this.controller, side),
                },
                'Sub',
              ),
            ),
          ),
        ),
      ),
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
