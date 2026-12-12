import { Component } from '../core/Component.js';
import { cx, h } from '../core/dom.js';
import { clockTime } from '../core/time.js';

const LABEL = { timeout: 'Timeout', sub: 'Substitution', remark: 'Remark' };

/** Timeouts, substitutions, cards and remarks, each with set, score and time: "Set 1 · 15–15 · Yellow card for Team A player #4". */
export class Incidents extends Component {
  /** `newestFirst` for the live list; a set's own recap reads oldest first. */
  constructor(match, { setNumber = null, newestFirst = false } = {}) {
    super();
    Object.assign(this, { match, setNumber, newestFirst });
  }

  render() {
    const list = this.match.state.incidents(this.setNumber);
    if (this.newestFirst) list.reverse();
    return h(
      'section',
      { class: 'card flex col', 'aria-label': this.setNumber ? `Set ${this.setNumber} incidents` : 'Incidents' },
      list.length
        ? list.map((i) =>
            h(
              'div',
              { class: cx('log-row flex items-center gap-3 py-2 text-sm', i.side && `side-${i.side}`) },
              h('span', { class: 'text-muted text-xs shrink-0 tabular' }, [`Set ${i.set}`, i.score, clockTime(i.t)].filter(Boolean).join(' · ')),
              h('span', { class: 'grow', title: LABEL[i.type] }, i.text),
            ),
          )
        : h('p', { class: 'text-sm text-muted' }, 'No timeouts, substitutions or cards yet.'),
    );
  }
}
