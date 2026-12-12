import { Component } from '../core/Component.js';
import { h } from '../core/dom.js';
import { uid } from '../core/uid.js';
import { MAX_LIBEROS, MAX_PLAYERS, MAX_ROSTER } from '../models/constants.js';

/**
 * The scorer's roster for one team: shirt number, name, libero or not, and one captain.
 * Nothing else is recorded. `entries()` returns [{ number, name, position: 'L' | null, captain }]
 * for Team.checkRoster and Team.checkMatchRoster.
 */
export class MatchRosterEditor extends Component {
  #root = h('section', { class: 'flex col gap-2' });
  #group = `captain-${uid()}`;
  #rows;

  /**
   * Starts empty: the players are added one by one, so a team with six players has exactly six rows and nobody has to delete
   * filler. Pass `team` to start from its players (their ids are kept), or `count` for that many numbered rows.
   */
  constructor(count = 0, team = null) {
    super();
    if (team) {
      this.#rows = team.players.map((p) => ({
        key: uid(),
        id: p.id,
        number: String(p.number),
        name: p.name,
        libero: p.position === 'L',
        captain: team.captainId === p.id,
      }));
      return;
    }
    this.#rows = Array.from({ length: count }, (_, i) => ({
      key: uid(),
      number: String(i + 1),
      name: '',
      libero: false,
      captain: i === 0,
    }));
  }

  entries() {
    return this.#rows
      .filter((r) => r.number.trim() || r.name.trim())
      .map((r) => ({
        id: r.id,
        number: r.number.trim() === '' ? NaN : Number(r.number),
        name: r.name.trim(),
        position: r.libero ? 'L' : null,
        captain: r.captain,
      }));
  }

  /** "9 players + 1 libero": what the roster holds now. */
  summary() {
    return this.#count();
  }

  render() {
    this.#paint();
    return this.#root;
  }

  /** "9 players + 1 libero": the roster is up to 12 players plus 2 liberos. */
  #count() {
    const liberos = this.#rows.filter((r) => r.libero).length;
    const players = this.#rows.length - liberos;
    return `${players} ${players === 1 ? 'player' : 'players'} + ${liberos} ${liberos === 1 ? 'libero' : 'liberos'}`;
  }

  #nextNumber() {
    const used = this.#rows.map((r) => Number(r.number)).filter(Number.isInteger);
    return used.length ? Math.max(...used) + 1 : 1;
  }

  #paint() {
    this.#root.replaceChildren(
      h(
        'div',
        { class: 'flex items-center justify-between' },
        h('span', { class: 'text-sm text-muted' }, 'Roster for this match'),
        h('span', { class: 'chip tabular' }, this.#count()),
      ),
      this.#rows.length ? null : h('p', { class: 'text-sm text-muted', 'aria-label': 'Empty roster' }, 'No players yet. Add each player with the button below: shirt number, name, and tick L for a libero.'),
      ...this.#rows.map((row, index) =>
        h(
          'div',
          { class: 'flex items-center gap-2' },
          h('input', {
            class: 'input w-16 text-center tabular',
            type: 'number',
            inputmode: 'numeric',
            min: 1,
            max: 99,
            value: row.number,
            placeholder: '#',
            'aria-label': `Shirt number, player ${index + 1}`,
            onInput: (e) => {
              row.number = e.target.value;
            },
          }),
          h('input', {
            class: 'input grow',
            value: row.name,
            placeholder: 'Name',
            'aria-label': `Name, player ${index + 1}`,
            onInput: (e) => {
              row.name = e.target.value;
            },
          }),
          h(
            'label',
            { class: 'flex items-center gap-1 text-xs' },
            h('input', {
              type: 'checkbox',
              checked: row.libero,
              'aria-label': `Libero: player ${index + 1}`,
              onChange: (e) => {
                row.libero = e.target.checked;
              },
            }),
            'L',
          ),
          h(
            'label',
            { class: 'flex items-center gap-1 text-xs' },
            h('input', {
              type: 'radio',
              name: this.#group,
              checked: row.captain,
              'aria-label': `Captain: player ${index + 1}`,
              onChange: () => {
                this.#rows.forEach((r) => (r.captain = r === row));
              },
            }),
            'C',
          ),
          h(
            'button',
            {
              class: 'btn btn-sm',
              type: 'button',
              'aria-label': `Remove player ${index + 1}`,
              onClick: () => {
                this.#rows.splice(index, 1);
                this.#paint();
              },
            },
            '✕',
          ),
        ),
      ),
      h(
        'button',
        {
          class: 'btn btn-sm',
          type: 'button',
          disabled: this.#rows.length >= MAX_ROSTER,
          onClick: () => {
            this.#rows.push({ key: uid(), number: String(this.#nextNumber()), name: '', libero: false, captain: false });
            this.#paint();
            [...this.#root.querySelectorAll('input')].at(-1)?.focus();
          },
        },
        this.#rows.length >= MAX_ROSTER ? `Roster is full (${MAX_PLAYERS} players + ${MAX_LIBEROS} liberos)` : '+ Add player',
      ),
      h(
        'span',
        { class: 'text-xs text-muted' },
        `A roster is up to ${MAX_PLAYERS} players plus ${MAX_LIBEROS} liberos. L: libero. C: the captain, one per team, not a libero. The first six non-liberos start.`,
      ),
    );
  }
}
