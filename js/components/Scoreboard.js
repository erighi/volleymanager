import { Component } from '../core/Component.js';
import { cx, h } from '../core/dom.js';
import { MatchClock } from './MatchClock.js';

const pips = (max, used) =>
  max === null
    ? h('span', { class: 'text-xs text-muted tabular', 'aria-label': `${used} timeouts used, unlimited` }, `${used} used`)
    : h(
        'span',
        { class: 'flex gap-1', 'aria-label': `${used} of ${max} used` },
        Array.from({ length: max }, (_, i) => h('span', { class: cx('pip', i < used && 'is-used') })),
      );

/** "First to 21 · cap 23", or "Open set" when the scorer decides. */
export const targetText = (config, setNumber) => {
  const target = config.targetFor(setNumber);
  if (target === null) return 'Open set';
  const cap = config.capFor(setNumber);
  return `First to ${target}${cap ? ` · cap ${cap}` : ''}`;
};

/**
 * Shared by both views: names, set score, sets won, server, timeout pips.
 * `sides` is the left-to-right order of the teams; each team keeps its own colour.
 */
export class Scoreboard extends Component {
  constructor(match, sides = ['home', 'away'], { underTeam = null, history = true } = {}) {
    super();
    this.match = match;
    this.sides = sides;
    this.showHistory = history; // finished sets' scores under the score (the scorer's screen leaves them out to keep everything on one screen)
    this.underTeam = underTeam; // (side) => a node shown under a team's timeout pips (the scorer's Timeout button), or null
  }

  #team(side) {
    const { state, match } = this;
    const set = state.current;
    // the score flashes slowly for 2 seconds when the team has just scored and is one point from the set
    const last = state.log.at(-1);
    const flash = state.needsOnePoint(side) && last?.type === 'point' && last.side === side;
    return h(
      'div',
      { class: `side-${side} flex col items-center gap-2 grow` },
      h('span', { class: 'text-sm bold upper text-side truncate w-full text-center' }, match.team(side).name),
      h('span', { class: cx('text-score bold tabular', flash && 'score-flash') }, String(set.score[side])),
      h(
        'div',
        { class: 'flex items-center gap-3' },
        h('span', { class: cx('serve-dot', set.serving !== side && 'is-off'), title: 'Serving' }),
        pips(match.config.timeoutsPerSet, set.timeouts[side]),
      ),
      this.underTeam?.(side) ?? null,
    );
  }

  get state() {
    return this.match.state;
  }

  render() {
    const { state, match } = this;
    const [left, right] = this.sides;
    const set = state.current;
    const status = state.status;

    return h(
      'section',
      { class: 'card flex col gap-3', 'aria-label': 'Scoreboard' },
      h(
        'div',
        { class: 'flex justify-between items-center text-xs text-muted' },
        h('span', { class: 'upper bold' }, `Set ${set.number}`),
        status === 'finished'
          ? h('span', { class: 'chip chip-done' }, 'Final')
          : h('span', { class: 'chip chip-live' }, status === 'live' ? 'Live' : status === 'awaiting_end' ? 'To confirm' : 'Between sets'),
        h('span', {}, targetText(match.config, set.number)),
      ),
      h(
        'div',
        { class: 'flex justify-between items-center text-xs text-muted' },
        h('span', { class: 'truncate' }, match.config.name),
        match.config.timeLimitMin === null ? null : new MatchClock(match).render(),
      ),
      h(
        'div',
        { class: 'flex items-center gap-2' },
        this.#team(left),
        h(
          'div',
          { class: 'flex col items-center gap-1 shrink-0' },
          h('span', { class: 'text-xl bold tabular' }, `${state.setsWon[left]}–${state.setsWon[right]}`),
          h('span', { class: 'text-xs text-muted upper' }, 'Sets'),
        ),
        this.#team(right),
      ),
      this.showHistory && state.sets.some((set) => set.winner) ? this.#history() : null,
    );
  }

  /** Finished sets, one row each, with a column per team under its own name. */
  #history() {
    const { match } = this;
    const finished = this.state.sets.filter((s) => s.winner);
    return h(
      'table',
      { class: 'table text-sm tabular', 'aria-label': 'Set scores' },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          h('th', {}, 'Set'),
          this.sides.map((side) => h('th', { class: `side-${side} text-side truncate` }, match.team(side).name)),
        ),
      ),
      h(
        'tbody',
        {},
        finished.map((set) =>
          h(
            'tr',
            {},
            h('td', {}, String(set.number)),
            this.sides.map((side) =>
              h('td', { class: cx(set.winner === side && 'bold') }, String(set.score[side])),
            ),
          ),
        ),
      ),
    );
  }
}
