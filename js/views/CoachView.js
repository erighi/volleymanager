import { h } from '../core/dom.js';
import { SIDES } from '../models/constants.js';
import { PlannedSubs } from '../components/PlannedSubs.js';
import { RotationPlanner } from '../components/RotationPlanner.js';
import { ScoutingTable } from '../components/ScoutingTable.js';
import { Segmented } from '../components/Segmented.js';
import { SetReview } from '../components/SetReview.js';
import { NoteDialog, PlayerSheet } from '../ui/dialogs.js';
import { MatchView } from './MatchView.js';

/**
 * The coach's own record of the match: scouting and set management.
 * It keeps its own rally tally (needed to follow rotations) and never reads
 * or writes the scorer's official record.
 */
export class CoachView extends MatchView {
  tabs() {
    return [
      { id: 'court', label: 'Court' },
      { id: 'scout', label: 'Scouting' },
      { id: 'plan', label: 'Plan' },
      { id: 'log', label: 'Log' },
    ];
  }

  panel(tab) {
    if (tab === 'scout') return new ScoutingTable(this.match).render();
    if (tab === 'plan') return this.#plan();
    return null;
  }

  /** Tap an on-court player: grade a touch, substitute, or plan a swap. */
  onCourtSelect() {
    return (side, playerId) => PlayerSheet.open(this.controller, side, playerId);
  }

  courtBadge() {
    const { state } = this.match;
    return (player) => {
      const marks = state.scoutCount(player.id);
      return marks ? `${marks} mark${marks === 1 ? '' : 's'}` : null;
    };
  }

  controls() {
    const { match, controller } = this;
    const { state, config } = match;
    const mine = match.mySide;

    return h(
      'section',
      { class: 'flex col gap-3', 'aria-label': 'Coaching tools' },
      h(
        'div',
        { class: 'flex col gap-1' },
        h('span', { class: 'text-xs text-muted' }, 'Scouting for'),
        new Segmented({
          label: 'Scouting for',
          options: SIDES.map((side) => ({ id: side, label: match.team(side).name })),
          value: mine,
          onChange: (side) => controller.setMySide(side),
        }).render(),
      ),
      h(
        'div',
        { class: 'grid cols-2 gap-3' },
        SIDES.map((side) =>
          h(
            'div',
            { class: `side-${side} flex col gap-2` },
            h(
              'button',
              { class: 'btn btn-side btn-lg', disabled: !state.isLive, onClick: () => controller.score(side, 'other') },
              `Rally: ${match.team(side).name}${side === mine ? ' (us)' : ''}`,
            ),
            this.timeoutButton(side, 'btn-sm'),
            h(
              'span',
              { class: 'text-xs text-muted text-center' },
              `Subs ${state.current.subs[side]} / ${config.subsPerSet ?? '∞'}`,
            ),
          ),
        ),
      ),
      h(
        'p',
        { class: 'text-xs text-muted text-center' },
        'Your own tally. Tap a player on the Court tab to scout, substitute or plan a swap.',
      ),
      state.status === 'live' ? null : new SetReview({ match, onNote: () => NoteDialog.open(controller, { placeholder: 'What will you change next set?' }) }).render(),
      h(
        'div',
        { class: 'grid cols-2 gap-3' },
        h('button', { class: 'btn', onClick: () => NoteDialog.open(controller) }, 'Add note'),
        h('button', { class: 'btn btn-danger', onClick: () => controller.undo() }, 'Undo last entry'),
      ),
    );
  }

  #plan() {
    const { match, controller } = this;
    const mine = match.mySide;
    const sides = [mine, ...SIDES.filter((s) => s !== mine)];
    return h(
      'div',
      { class: 'flex col gap-4' },
      ...sides.map((side) => new RotationPlanner({ match, side }).render()),
      new PlannedSubs({
        match,
        onMake: (side, plan) => controller.substitute(side, plan.outId, plan.inId, plan.id),
        onDrop: (side, plan) => controller.dropPlan(side, plan.id),
      }).render(),
    );
  }
}
