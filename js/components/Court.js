import { Component } from '../core/Component.js';
import { cx, h } from '../core/dom.js';
import { COURT_LAYOUT } from '../models/constants.js';

/**
 * One team's six on-court players in volleyball layout (front 4-3-2, back 5-6-1).
 * Pass `onSelect` to make slots tappable; the view decides what a tap means.
 */
export class Court extends Component {
  constructor({ match, side, selection = null, onSelect = null, badge = null, footer = null, label = null }) {
    super();
    Object.assign(this, { match, side, selection, onSelect, badge, footer, label });
  }

  render() {
    const { match, side } = this;
    const state = match.state;
    const set = state.current;
    const team = match.team(side);
    const lineup = set.lineups[side];

    const slots = COURT_LAYOUT.map((position) => {
      const player = team.player(lineup[position - 1]);
      const badgeText = this.badge?.(player) ?? null;
      const selected = this.selection?.is(side, player.id);
      const interactive = Boolean(this.onSelect) && state.isLive;

      const body = [
        h('span', { class: 'slot-pos' }, String(position)),
        h('span', { class: 'text-xl bold tabular' }, String(player.number)),
        player.name ? h('span', { class: 'text-xs text-muted truncate w-full' }, player.name) : null,
        badgeText ? h('span', { class: 'text-xs text-side bold' }, badgeText) : null,
      ];
      const className = cx(
        'slot',
        selected && 'is-selected',
        position === 1 && set.serving === side && 'is-server',
      );

      return interactive
        ? h(
            'button',
            {
              class: className,
              'aria-pressed': selected ? 'true' : 'false',
              'aria-label': `${player.label}, position ${position}`,
              onClick: () => this.onSelect(side, player.id),
            },
            ...body,
          )
        : h('div', { class: className }, ...body);
    });

    return h(
      'section',
      { class: `side-${side} card flex col gap-3`, 'aria-label': `${team.name} court` },
      h(
        'h2',
        { class: 'flex wrap justify-between items-center gap-1 text-sm upper text-side bold' },
        team.name,
        this.label ? h('span', { class: 'text-xs text-muted nowrap' }, this.label) : null,
      ),
      h('div', { class: 'court' }, ...slots),
      this.footer,
    );
  }
}
