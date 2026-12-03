import { h } from '../core/dom.js';
import { REASONS, SIDES } from '../models/constants.js';
import { MatchView } from './MatchView.js';

/** Fast, thumb-friendly point entry. Optionally credits a tapped player. */
export class ScorerView extends MatchView {
  onCourtSelect() {
    return (side, playerId) => this.selection.toggle(side, playerId);
  }

  #score(side, reason = 'other') {
    const playerId = this.selection.playerIdFor(side);
    this.selection.clear();
    this.controller.score(side, reason, playerId);
  }

  controls() {
    const { state } = this.match;
    return h(
      'section',
      { class: 'flex col gap-3', 'aria-label': 'Scoring' },
      h(
        'div',
        { class: 'grid cols-2 gap-3' },
        SIDES.map((side) =>
          h(
            'div',
            { class: `side-${side} flex col gap-2` },
            h(
              'button',
              {
                class: 'btn btn-side btn-lg',
                disabled: !state.isLive,
                onClick: () => this.#score(side),
              },
              `+1 ${this.match.team(side).name}`,
            ),
            this.timeoutButton(side, 'btn-sm'),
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

  /** Under each court: how the point was won, credited to the tapped player. */
  courtFooter(side) {
    const { state } = this.match;
    const selectedId = this.selection.playerIdFor(side);
    const player = selectedId ? this.match.team(side).player(selectedId) : null;
    const reasons = Object.entries(REASONS).filter(([key]) => key !== 'other');

    return h(
      'div',
      { class: 'flex col gap-2' },
      h(
        'p',
        { class: 'text-xs text-muted text-center' },
        player ? `Crediting ${player.label}` : 'Tap a player, then how the point was won',
      ),
      h(
        'div',
        { class: 'grid cols-2 gap-2' },
        reasons.map(([key, label]) =>
          h(
            'button',
            { class: 'btn btn-sm', disabled: !state.isLive, onClick: () => this.#score(side, key) },
            label,
          ),
        ),
      ),
    );
  }
}
