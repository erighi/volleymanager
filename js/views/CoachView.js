import { cx, h } from '../core/dom.js';
import { SIDES } from '../models/constants.js';
import { PlannedSubs } from '../components/PlannedSubs.js';
import { RotationPlanner } from '../components/RotationPlanner.js';
import { ScoutingTable } from '../components/ScoutingTable.js';
import { Segmented } from '../components/Segmented.js';
import { SetReview } from '../components/SetReview.js';
import { NoteDialog, PlayerSheet } from '../ui/dialogs.js';
import { Court } from '../components/Court.js';
import { MatchClock } from '../components/MatchClock.js';
import { targetText } from '../components/Scoreboard.js';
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

  /** The coach works on a board, not a watch-only display: a one-line status instead of the live scoreboard. */
  scoreboard() {
    const { match } = this;
    const { state } = match;
    const set = state.current;
    const mine = match.mySide;
    const theirs = SIDES.find((side) => side !== mine);
    const status = state.status === 'finished' ? 'Final' : state.isLive ? 'Live' : 'Between sets';
    return h(
      'section',
      { class: `side-${mine} card flex items-center justify-between gap-3`, 'aria-label': 'Match status' },
      h(
        'div',
        { class: 'flex col' },
        h('span', { class: 'text-xs text-muted upper bold' }, `Set ${set.number} · ${status}`),
        h('span', { class: 'text-sm' }, `Sets ${state.setsWon[mine]}–${state.setsWon[theirs]}`),
      ),
      h(
        'span',
        { class: 'text-xl bold tabular' },
        `${set.score[mine]}–${set.score[theirs]}`,
      ),
      h(
        'div',
        { class: 'flex col items-end gap-1 text-xs text-muted' },
        h('span', {}, set.serving === mine ? 'We serve' : 'They serve'),
        h('span', {}, targetText(match.config, set.number)),
        match.config.timeLimitMin === null ? null : new MatchClock(match).render(),
      ),
    );
  }

  panel(tab) {
    if (tab === 'court') return this.#board();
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

  /** Your court, tappable: grade, substitute, plan. The opponent is a compact rotation line you can scout from too. */
  #board() {
    const { match, selection } = this;
    const { state } = match;
    const mine = match.mySide;
    const theirs = SIDES.find((side) => side !== mine);
    const set = state.current;
    const open = (side, playerId) => PlayerSheet.open(this.controller, side, playerId);
    const opponent = match.team(theirs);
    return h(
      'div',
      { class: 'flex col gap-4' },
      new Court({
        match,
        side: mine,
        label: 'Your team',
        selection,
        onSelect: this.onCourtSelect(),
        badge: this.courtBadge(),
      }).render(),
      h(
        'section',
        { class: `side-${theirs} card flex col gap-2`, 'aria-label': `${opponent.name} lineup` },
        h('h2', { class: 'text-sm upper text-side bold' }, `${opponent.name} · rotation`),
        h(
          'div',
          { class: 'flex gap-2 wrap' },
          set.lineups[theirs].map((id, index) => {
            const player = opponent.player(id);
            return h(
              'button',
              {
                class: cx('btn btn-sm', index === 0 && set.serving === theirs && 'btn-primary'),
                disabled: !state.isLive,
                'aria-label': `${player.label}, position ${index + 1}`,
                onClick: () => open(theirs, id),
              },
              `${index + 1} · #${player.number}`,
            );
          }),
        ),
        h('span', { class: 'text-xs text-muted' }, 'Position 1 serves. Tap a player to scout them.'),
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
