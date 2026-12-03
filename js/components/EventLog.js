import { Component } from '../core/Component.js';
import { cx, h } from '../core/dom.js';

/** Newest-first play-by-play. */
export class EventLog extends Component {
  constructor(match) {
    super();
    this.match = match;
  }

  render() {
    const entries = [...this.match.state.log].reverse();
    return h(
      'section',
      { class: 'card flex col', 'aria-label': 'Match log' },
      entries.length
        ? entries.map((entry) => {
            const isEnd = entry.type === 'setEnd' || entry.type === 'matchEnd';
            return h(
              'div',
              {
                class: cx(
                  'log-row flex justify-between items-center gap-3 py-2 text-sm',
                  entry.side && `side-${entry.side}`,
                  isEnd && 'is-set-end px-2 rounded-sm',
                ),
              },
              h('span', { class: 'text-muted text-xs shrink-0' }, entry.set ? `S${entry.set}` : ''),
              h('span', { class: cx('grow', entry.side && entry.type === 'point' && 'text-side') }, entry.text),
              h('span', { class: 'tabular bold shrink-0' }, entry.score),
            );
          })
        : h('p', { class: 'text-sm text-muted' }, 'Nothing has happened yet.'),
    );
  }
}
