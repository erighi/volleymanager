import { Component } from '../core/Component.js';
import { h } from '../core/dom.js';
import { SIDES } from '../models/constants.js';

/** Substitutions queued by the coach, each executable with one tap. */
export class PlannedSubs extends Component {
  constructor({ match, onMake, onDrop, sides = null }) {
    super();
    Object.assign(this, { match, onMake, onDrop, sides });
  }

  render() {
    const { match } = this;
    const { state } = match;
    const sides = this.sides ?? [match.mySide, ...SIDES.filter((s) => s !== match.mySide)];

    return h(
      'section',
      { class: 'card flex col gap-3', 'aria-label': 'Planned substitutions' },
      h('h2', { class: 'text-sm upper text-muted bold' }, 'Planned substitutions'),
      ...sides.map((side) => {
        const team = match.team(side);
        const plans = state.plans[side];
        return h(
          'div',
          { class: `side-${side} flex col gap-2` },
          h('span', { class: 'text-xs upper bold text-side' }, team.name),
          plans.length
            ? plans.map((plan) =>
                h(
                  'div',
                  { class: 'flex items-center gap-2' },
                  h(
                    'span',
                    { class: 'grow text-sm truncate' },
                    `${team.player(plan.inId).label} for ${team.player(plan.outId).label}`,
                  ),
                  h(
                    'button',
                    { class: 'btn btn-side btn-sm', disabled: !state.isLive, onClick: () => this.onMake(side, plan) },
                    'Make sub',
                  ),
                  h(
                    'button',
                    { class: 'btn btn-sm btn-danger', 'aria-label': 'Cancel planned substitution', onClick: () => this.onDrop(side, plan) },
                    '✕',
                  ),
                ),
              )
            : h('span', { class: 'text-xs text-muted' }, 'Nothing planned.'),
        );
      }),
      h('p', { class: 'text-xs text-muted' }, 'Plan one by tapping a player on the Court tab.'),
    );
  }
}
