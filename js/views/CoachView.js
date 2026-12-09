import { h } from '../core/dom.js';
import { FORMATIONS, SIDES } from '../models/constants.js';
import { PlannedSubs } from '../components/PlannedSubs.js';
import { PointsSummary } from '../components/PointsSummary.js';
import { RotationPlanner } from '../components/RotationPlanner.js';
import { ScoutingTable } from '../components/ScoutingTable.js';
import { SetReview } from '../components/SetReview.js';
import { FormationDialog, NoteDialog, PlayerPickDialog, PlayerSheet, substituteWithCaptain } from '../ui/dialogs.js';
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
  /** The coach gets the recap of the match too (with its remarks), though nothing is confirmed on this screen. */
  get showsEndRecap() {
    return true;
  }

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
        h(
          'button',
          {
            class: 'btn btn-sm',
            type: 'button',
            disabled: state.status === 'finished',
            'aria-label': 'Change formation',
            onClick: () => FormationDialog.open(this.controller, mine),
          },
          `Formation: ${FORMATIONS[state.formation[mine]]}`,
        ),
        h('span', {}, targetText(match.config, set.number)),
        match.config.timeLimitMin === null ? null : new MatchClock(match).render(),
      ),
    );
  }

  /**
   * The teams the coach scouts and manages. For now only their own: the opponent is hidden
   * everywhere except the score tally. Scouting both teams, or the opponent, comes later.
   */
  /** Only our own lineup is asked for; the opponent keeps the default one. */
  lineupSides() {
    return this.scoutedSides();
  }

  scoutedSides() {
    return [this.match.mySide];
  }

  panel(tab) {
    if (tab === 'court') return this.#board();
    if (tab === 'scout') {
      const sides = this.scoutedSides();
      return h('div', { class: 'flex col gap-4' }, ...sides.map((side) => new PointsSummary(this.match, side).render()), new ScoutingTable(this.match, sides).render());
    }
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

  /**
   * The ways a point is won or lost for the scouted team. Winning ways credit one of our
   * players (attack, ace, block); losing ways are the opponent's (not scouted) or our own
   * error, which can name who made it. Each button is [label, reason, ask-for-a-player?].
   */
  #waysFor(side) {
    const mine = this.match.mySide;
    return side === mine
      ? [
          ['Attack', 'attack', true],
          ['Ace', 'ace', 'server'],
          ['Block', 'block', true],
          ['Their error', 'error', false],
        ]
      : [
          ['Their attack', 'attack', false],
          ['Their ace', 'ace', false],
          ['Their block', 'block', false],
          ['Our error', 'error', true],
        ];
  }

  /** Record a point for `side` with its way, asking which of our players when that matters. */
  #award(side, label, reason, askPlayer) {
    const { controller, match } = this;
    // An ace can only come from the serving player, so there is nobody to ask.
    if (askPlayer === 'server') return controller.score(side, reason, match.state.current.lineups[side][0]);
    if (!askPlayer) return controller.score(side, reason);
    return PlayerPickDialog.open(controller, match.mySide, `${label}: who?`, (playerId) =>
      controller.score(side, reason, playerId),
    );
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
            h(
              'div',
              { class: 'grid cols-2 gap-2', 'aria-label': side === mine ? 'We won the point by' : 'We lost the point by' },
              this.#waysFor(side).map(([label, reason, ask]) =>
                h(
                  'button',
                  {
                    class: 'btn btn-sm',
                    // Only the serving team can ace.
                    disabled: !state.isLive || (reason === 'ace' && state.current.serving !== side),
                    onClick: () => this.#award(side, label, reason, ask),
                  },
                  label,
                ),
              ),
            ),
            this.timeoutButton(side, 'btn-sm'),
            side === mine
              ? h(
                  'span',
                  { class: 'text-xs text-muted text-center' },
                  `Subs ${state.current.subs[side]} / ${config.subsPerSet ?? '∞'}`,
                )
              : null,
          ),
        ),
      ),
      h(
        'p',
        { class: 'text-xs text-muted text-center' },
        'Your own tally: say how each point was won or lost. Tap a player on the Court tab to scout, substitute or plan a swap.',
      ),
      state.status === 'live' ? null : new SetReview({ match, onNote: () => NoteDialog.open(controller, { placeholder: 'What will you change next set?', sides: this.scoutedSides() }) }).render(),
      h(
        'div',
        { class: 'grid cols-2 gap-3' },
        h('button', { class: 'btn', onClick: () => NoteDialog.open(controller, { sides: this.scoutedSides() }) }, 'Add note'),
        h('button', { class: 'btn btn-danger', onClick: () => controller.undo() }, 'Undo last entry'),
      ),
    );
  }

  /** Your court, tappable: grade, substitute, plan. The opponent is not shown (scouting them comes later). */
  #board() {
    const { match, selection } = this;
    return h(
      'div',
      { class: 'flex col gap-4' },
      new Court({
        match,
        side: match.mySide,
        label: 'Your team',
        selection,
        onSelect: this.onCourtSelect(),
        badge: this.courtBadge(),
      }).render(),
    );
  }

  #plan() {
    const { match, controller } = this;
    const sides = this.scoutedSides();
    return h(
      'div',
      { class: 'flex col gap-4' },
      ...sides.map((side) => new RotationPlanner({ match, side }).render()),
      new PlannedSubs({
        match,
        sides,
        onMake: (side, plan) => substituteWithCaptain(controller, side, plan.outId, plan.inId, { planId: plan.id }),
        onDrop: (side, plan) => controller.dropPlan(side, plan.id),
      }).render(),
    );
  }
}
