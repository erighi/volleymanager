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
const targetText = (config, setNumber) => {
  const target = config.targetFor(setNumber);
  if (target === null) return 'Open set';
  const cap = config.capFor(setNumber);
  return `First to ${target}${cap ? ` · cap ${cap}` : ''}`;
};

/** Shared by both views: names, set score, sets won, server, timeout pips. */
export class Scoreboard extends Component {
  constructor(match) {
    super();
    this.match = match;
  }

  #team(side) {
    const { state, match } = this;
    const set = state.current;
    return h(
      'div',
      { class: `side-${side} flex col items-center gap-2 grow` },
      h('span', { class: 'text-sm bold upper text-side truncate w-full text-center' }, match.team(side).name),
      h('span', { class: 'text-score bold tabular' }, String(set.score[side])),
      h(
        'div',
        { class: 'flex items-center gap-3' },
        h('span', { class: cx('serve-dot', set.serving !== side && 'is-off'), title: 'Serving' }),
        pips(match.config.timeoutsPerSet, set.timeouts[side]),
      ),
    );
  }

  get state() {
    return this.match.state;
  }

  render() {
    const { state, match } = this;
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
          : h('span', { class: 'chip chip-live' }, status === 'live' ? 'Live' : 'Between sets'),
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
        this.#team('home'),
        h(
          'div',
          { class: 'flex col items-center gap-1 shrink-0' },
          h('span', { class: 'text-xl bold tabular' }, `${state.setsWon.home}–${state.setsWon.away}`),
          h('span', { class: 'text-xs text-muted upper' }, 'Sets'),
        ),
        this.#team('away'),
      ),
      state.sets.length > 1 ? this.#history() : null,
    );
  }

  #history() {
    return h(
      'div',
      { class: 'flex gap-3 justify-center wrap text-sm text-muted tabular' },
      this.state.sets
        .filter((s) => s.winner)
        .map((s) =>
          h('span', { class: `side-${s.winner} text-side` }, `${s.score.home}–${s.score.away}`),
        ),
    );
  }
}
