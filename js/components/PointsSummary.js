import { Component } from '../core/Component.js';
import { h } from '../core/dom.js';

const WON = [
  ['attack', 'Attack'],
  ['ace', 'Ace'],
  ['block', 'Block'],
  ['error', 'Their error'],
  ['other', 'Other'],
];
const LOST = [
  ['attack', 'Their attack'],
  ['ace', 'Their ace'],
  ['block', 'Their block'],
  ['error', 'Our error'],
  ['other', 'Other'],
];

/**
 * How the scouted team won and lost its points, and which of its players did it
 * (kills, aces, blocks, errors). `side` is the scouted team.
 */
export class PointsSummary extends Component {
  constructor(match, side) {
    super();
    this.match = match;
    this.side = side;
  }

  render() {
    const { match, side } = this;
    const { state } = match;
    const team = match.team(side);
    const other = side === 'home' ? 'away' : 'home';
    const count = (winner, key) => String(state.reasonTotals[winner][key] ?? 0);
    const waysRow = (title, list, winner) =>
      h(
        'div',
        { class: 'flex col gap-1' },
        h('span', { class: 'text-xs upper bold text-muted' }, title),
        h(
          'div',
          { class: 'flex gap-3 wrap text-sm tabular' },
          list.map(([key, label]) => h('span', {}, `${label} ${count(winner, key)}`)),
        ),
      );
    const rows = team.players
      .map((p) => ({ p, stat: state.statFor(p.id) }))
      .filter(({ stat }) => stat.points || stat.errors);

    return h(
      'section',
      { class: `side-${side} card flex col gap-3`, 'aria-label': 'How points were won and lost' },
      h('h2', { class: 'text-sm upper text-side bold' }, `${team.name} · points`),
      waysRow('Points we won', WON, side),
      waysRow('Points we lost', LOST, other),
      rows.length
        ? h(
            'table',
            { class: 'table text-sm tabular' },
            h('thead', {}, h('tr', {}, ['Player', 'Att', 'Ace', 'Blk', 'Err'].map((label) => h('th', {}, label)))),
            h(
              'tbody',
              {},
              rows.map(({ p, stat }) =>
                h(
                  'tr',
                  {},
                  h('td', { class: 'truncate' }, p.label),
                  h('td', {}, String(stat.attack)),
                  h('td', {}, String(stat.ace)),
                  h('td', {}, String(stat.block)),
                  h('td', {}, String(stat.errors)),
                ),
              ),
            ),
          )
        : h('p', { class: 'text-xs text-muted' }, 'Name the player when you record an attack, ace, block or error to see them here.'),
    );
  }
}
