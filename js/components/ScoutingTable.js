import { Component } from '../core/Component.js';
import { h } from '../core/dom.js';
import { SIDES, SKILLS, signed } from '../models/constants.js';

const SHORT = { serve: 'Srv', receive: 'Rec', set: 'Set', attack: 'Atk', block: 'Blk' };

/** "3 · +1.3" = three marks, average level +1.3 (on the scale -2 to +2). */
export const markCell = ({ count, sum }) => (count ? `${count} · ${signed(Number((sum / count).toFixed(1)))}` : '–');

/** Everything the coach has scouted so far, per player, for both teams (own team first). */
export class ScoutingTable extends Component {
  /** @param sides the teams to list; default both, own team first. */
  constructor(match, sides = null) {
    super();
    this.match = match;
    this.sides = sides;
  }

  render() {
    const { match } = this;
    const sides = this.sides ?? [match.mySide, ...SIDES.filter((s) => s !== match.mySide)];
    return h('div', { class: 'flex col gap-4' }, ...sides.map((side) => this.#team(side)));
  }

  #team(side) {
    const { match } = this;
    const { state } = match;
    const team = match.team(side);
    const scouted = team.players.filter((p) => state.scoutCount(p.id) > 0);

    return h(
      'section',
      { class: `side-${side} card flex col gap-3`, 'aria-label': `${team.name} scouting` },
      h(
        'div',
        { class: 'flex justify-between items-center' },
        h('h2', { class: 'text-sm upper text-side bold truncate' }, `${team.name}${side === match.mySide ? ' (us)' : ''}`),
        h('span', { class: 'text-xs text-muted' }, 'marks · average (-2 to +2)'),
      ),
      scouted.length
        ? h(
            'table',
            { class: 'table text-sm tabular' },
            h(
              'thead',
              {},
              h(
                'tr',
                {},
                h('th', {}, 'Player'),
                ...Object.keys(SKILLS).map((skill) => h('th', { title: SKILLS[skill] }, SHORT[skill])),
              ),
            ),
            h(
              'tbody',
              {},
              ...scouted.map((p) =>
                h(
                  'tr',
                  {},
                  h('td', { class: 'truncate' }, p.label),
                  ...Object.keys(SKILLS).map((skill) => h('td', {}, markCell(state.scoutOf(p.id)[skill]))),
                ),
              ),
              h(
                'tr',
                { class: 'is-leader' },
                h('td', {}, 'Team'),
                ...Object.keys(SKILLS).map((skill) => h('td', {}, markCell(state.scoutTeam(side)[skill]))),
              ),
            ),
          )
        : h('p', { class: 'text-sm text-muted' }, 'No marks yet. Tap a player on the Court tab to rate a serve, reception, attack or block.'),
    );
  }
}
