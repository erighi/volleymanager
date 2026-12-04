import { Component } from '../core/Component.js';
import { h } from '../core/dom.js';
import { SKILLS } from '../models/constants.js';
import { markCell } from './ScoutingTable.js';

/** Between sets: the coach's tally and scouting for the set just played, plus a prompt to note adjustments. */
export class SetReview extends Component {
  constructor({ match, onNote }) {
    super();
    Object.assign(this, { match, onNote });
  }

  render() {
    const { match } = this;
    const { state } = match;
    const set = state.current;
    const side = match.mySide;
    const totals = state.scoutTeam(side, { set: set.number });
    const any = Object.values(totals).some((t) => t.count > 0);

    return h(
      'section',
      { class: `side-${side} card flex col gap-3`, 'aria-label': `Set ${set.number} review` },
      h(
        'div',
        { class: 'flex justify-between items-center' },
        h('h2', { class: 'text-sm upper text-muted bold' }, `Set ${set.number} review`),
        h('span', { class: 'bold tabular' }, `${set.score.home}–${set.score.away} (your tally)`),
      ),
      any
        ? h(
            'table',
            { class: 'table text-sm tabular' },
            h('thead', {}, h('tr', {}, h('th', {}, match.team(side).name), ...Object.values(SKILLS).map((l) => h('th', {}, l)))),
            h('tbody', {}, h('tr', {}, h('td', {}, 'Marks · avg'), ...Object.keys(SKILLS).map((k) => h('td', {}, markCell(totals[k]))))),
          )
        : h('p', { class: 'text-sm text-muted' }, 'No scouting marks recorded this set.'),
      h('button', { class: 'btn btn-side', onClick: () => this.onNote() }, 'Write adjustments for next set'),
    );
  }
}
