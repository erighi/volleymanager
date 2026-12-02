import { Component } from '../core/Component.js';
import { h } from '../core/dom.js';
import { REASONS, SIDES } from '../models/constants.js';

/** Team point breakdown plus per-player scoring, for both teams. */
export class StatsTable extends Component {
  constructor(match) {
    super();
    this.match = match;
  }

  render() {
    const { match } = this;
    const { reasonTotals } = match.state;

    const breakdown = h(
      'section',
      { class: 'card flex col gap-3' },
      h('h2', { class: 'text-sm upper text-muted bold' }, 'How points were won'),
      h(
        'table',
        { class: 'table text-sm tabular' },
        h(
          'thead',
          {},
          h(
            'tr',
            {},
            h('th', {}, ''),
            ...Object.values(REASONS).map((label) => h('th', {}, label)),
          ),
        ),
        h(
          'tbody',
          {},
          ...SIDES.map((side) =>
            h(
              'tr',
              { class: `side-${side}` },
              h('td', { class: 'text-side bold truncate' }, match.team(side).name),
              ...Object.keys(REASONS).map((key) => h('td', {}, String(reasonTotals[side][key] ?? 0))),
            ),
          ),
        ),
      ),
    );

    return h('div', { class: 'flex col gap-4' }, breakdown, ...SIDES.map((s) => this.#players(s)));
  }

  #players(side) {
    const { match } = this;
    const rows = match.team(side).players.map((p) => ({ p, s: match.state.statFor(p.id) }));
    rows.sort((a, b) => b.s.points - a.s.points || a.p.number - b.p.number);
    const scorers = rows.filter((r) => r.s.points > 0);

    return h(
      'section',
      { class: `side-${side} card flex col gap-3` },
      h('h2', { class: 'text-sm upper text-side bold' }, `${match.team(side).name} · scorers`),
      scorers.length
        ? h(
            'table',
            { class: 'table text-sm tabular' },
            h(
              'thead',
              {},
              h('tr', {}, h('th', {}, 'Player'), h('th', {}, 'Pts'), h('th', {}, 'Atk'), h('th', {}, 'Ace'), h('th', {}, 'Blk')),
            ),
            h(
              'tbody',
              {},
              ...scorers.map(({ p, s }) =>
                h(
                  'tr',
                  {},
                  h('td', { class: 'truncate' }, p.label),
                  h('td', { class: 'bold' }, String(s.points)),
                  h('td', {}, String(s.attack)),
                  h('td', {}, String(s.ace)),
                  h('td', {}, String(s.block)),
                ),
              ),
            ),
          )
        : h('p', { class: 'text-sm text-muted' }, 'No individual points credited yet.'),
    );
  }
}
