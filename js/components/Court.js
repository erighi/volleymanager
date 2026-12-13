import { Component } from '../core/Component.js';
import { cx, h } from '../core/dom.js';
import { COURT_LAYOUT } from '../models/constants.js';
import { pie } from './Pie.js';

/**
 * One team's six on-court players as a pie of six slices (front row 4-3-2 at the top, back row 5-6-1 below).
 * Pass `onSelect` to make slots tappable; the view decides what a tap means.
 */
export class Court extends Component {
  constructor({ match, side, selection = null, onSelect = null, badge = null, footer = null, label = null, names = true }) {
    super();
    Object.assign(this, { match, side, selection, onSelect, badge, footer, label, names }); // names: false = numbers only (the spectator's board)
  }

  render() {
    const { match, side } = this;
    const state = match.state;
    const set = state.current;
    const team = match.team(side);
    const lineup = set.lineups[side];
    const subbing = new Set(state.plans[side].map((p) => p.outId));

    const slots = COURT_LAYOUT.map((position) => {
      const player = team.player(lineup[position - 1]);
      if (player.isGhost) {
        // 5 player rule: nobody stands here, but the ghost rotates like a player
        return { position, interactive: false, className: cx('is-ghost'), attrs: { 'aria-label': `Ghost, position ${position}` }, number: h('span', { class: 'text-lg bold' }, 'Ghost'), sub: [], extras: [] };
      }
      const badgeText = this.badge?.(player) ?? null;
      const selected = this.selection?.is(side, player.id);

      const originalId = set.replacing?.[side]?.[player.id];
      const original = originalId ? team.player(originalId) : null;

      const isCaptain = state.captainOnCourt(side) === player.id;
      const numberClass = cx('text-xl', 'bold', 'tabular', isCaptain && 'num-captain');

      const number = h('span', { class: numberClass, title: isCaptain ? 'Captain' : null }, String(player.number));
      const sub = [
        this.names && player.name ? h('span', { class: 'text-xs text-muted truncate w-full slot-name' }, player.name) : null,
        badgeText ? h('span', { class: 'text-xs text-side bold' }, badgeText) : null,
      ];
      const extras = [
        player.position === 'L' ? h('span', { class: 'slot-marks', title: 'Libero' }, 'L') : null,
      ];
      const isSubbing = subbing.has(player.id);
      const isServer = position === 1 && set.serving === side;
      const interactive = Boolean(this.onSelect) && state.isLive;
      return {
        position,
        interactive,
        className: cx(isSubbing && 'is-subbing', selected && 'is-selected', isServer && 'is-server'),
        attrs: interactive ? { 'aria-pressed': selected ? 'true' : 'false', 'aria-label': `${this.names ? player.label : `#${player.number}`}, position ${position}` } : {},
        onClick: () => this.onSelect(side, player.id),
        number,
        sub,
        extras,
        lock: state.isLocked(side, player.id) ? h('span', { role: 'img', 'aria-label': 'Already swapped this set', title: 'Already swapped this set' }, '🔒') : null,
        corner: original ? h('span', { title: `Replaced #${original.number}`, 'aria-label': `Replaced number ${original.number}` }, String(original.number)) : null,
      };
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
      pie(slots, { 'aria-label': `${team.name} positions` }),
      this.footer,
    );
  }
}
