import { Component } from '../core/Component.js';
import { cx, h } from '../core/dom.js';
import { clockTime } from '../core/time.js';
import { cardIcon } from './CardIcon.js';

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
              h('span', { class: 'text-muted text-xs shrink-0 tabular' }, [entry.set ? `S${entry.set}` : '', clockTime(entry.t)].filter(Boolean).join(' · ')),
              h(
                'span',
                { class: cx('grow flex items-center gap-2', entry.side && entry.type === 'point' && 'text-side') },
                entry.card ? cardIcon(entry.card) : null,
                h('span', {}, entry.text),
              ),
              h('span', { class: 'tabular bold shrink-0' }, entry.score),
            );
          })
        : h('p', { class: 'text-sm text-muted' }, 'Nothing has happened yet.'),
    );
  }
}
