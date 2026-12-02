import { h } from '../core/dom.js';
import { SIDES } from '../models/constants.js';
import { LineupDialog, NoteDialog, SubstitutionDialog } from '../ui/dialogs.js';
import { MatchView } from './MatchView.js';

/** Same live picture as the scorer, but for decisions: subs, timeouts, lineups, notes. */
export class CoachView extends MatchView {
  get role() {
    return 'coach';
  }

  /** Tap an on-court player to substitute them. */
  onCourtSelect() {
    return (side, playerId) => SubstitutionDialog.open(this.controller, side, playerId);
  }

  onStartSet() {
    LineupDialog.open(this.controller);
  }

  controls() {
    const { state, config } = this.match;
    return h(
      'section',
      { class: 'flex col gap-3', 'aria-label': 'Coaching tools' },
      h(
        'div',
        { class: 'grid cols-2 gap-3' },
        SIDES.map((side) =>
          h(
            'div',
            { class: `side-${side} flex col gap-2 card p-3` },
            h('span', { class: 'text-xs upper bold text-side truncate' }, this.match.team(side).name),
            this.timeoutButton(side),
            h(
              'span',
              { class: 'text-xs text-muted text-center' },
              `Subs ${state.current.subs[side]} / ${config.subsPerSet}`,
            ),
          ),
        ),
      ),
      h(
        'p',
        { class: 'text-xs text-muted text-center' },
        'Tap a player on court to substitute. Switch to Scorer to enter points.',
      ),
      h('button', { class: 'btn', onClick: () => NoteDialog.open(this.controller) }, 'Add note'),
    );
  }
}
