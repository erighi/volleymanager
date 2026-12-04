import { Component } from '../core/Component.js';
import { cx, h } from '../core/dom.js';
import { upcomingRotations } from '../models/rotation.js';
import { MiniCourt } from './MiniCourt.js';

const label = (i) => (i === 0 ? 'Now' : i === 1 ? 'Next' : `In ${i}`);

/** The six rotations a team will go through from its current lineup. */
export class RotationPlanner extends Component {
  constructor({ match, side }) {
    super();
    Object.assign(this, { match, side });
  }

  render() {
    const { match, side } = this;
    const team = match.team(side);
    const set = match.state.current;
    const done = set.rotations[side] % 6;

    return h(
      'section',
      { class: `side-${side} card flex col gap-3`, 'aria-label': `${team.name} rotation` },
      h(
        'div',
        { class: 'flex justify-between items-center' },
        h('h2', { class: 'text-sm upper text-side bold truncate' }, `${team.name} rotation`),
        h('span', { class: 'text-xs text-muted' }, `Rotation ${done + 1} of 6`),
      ),
      h(
        'div',
        { class: 'flex gap-2 overflow-auto py-1' },
        upcomingRotations(set.lineups[side]).map((lineup, i) =>
          h(
            'div',
            { class: cx('rotation-card flex col items-center gap-1', i === 0 && 'is-now') },
            h('span', { class: cx('text-xs bold', i === 0 ? 'text-side' : 'text-muted') }, label(i)),
            new MiniCourt({ team, lineup }).render(),
          ),
        ),
      ),
      h('p', { class: 'text-xs text-muted' }, 'Outlined number = server. Follows substitutions and side-outs.'),
    );
  }
}
