import { Component } from '../core/Component.js';
import { h } from '../core/dom.js';
import { uid } from '../core/uid.js';

/**
 * Editable roster: one row per player (shirt number + name), with add and
 * remove. `entries()` returns [{ number, name }] ready for Team.setRoster;
 * a row with a name but no number is returned with number NaN, so
 * Team.checkRoster rejects it with a clear message.
 */
export class PlayerListEditor extends Component {
  #root = h('section', { class: 'flex col gap-2' });
  #rows;

  constructor(players = []) {
    super();
    this.#rows = players.map((p) => ({ key: uid(), number: String(p.number), name: p.name }));
  }

  entries() {
    return this.#rows
      .filter((r) => r.number.trim() || r.name.trim())
      .map((r) => ({ number: r.number.trim() === '' ? NaN : Number(r.number), name: r.name.trim() }));
  }

  render() {
    this.#paint();
    return this.#root;
  }

  #nextNumber() {
    const used = this.#rows.map((r) => Number(r.number)).filter(Number.isInteger);
    return used.length ? Math.max(...used) + 1 : 1;
  }

  #updateCount() {
    const chip = this.#root.querySelector('.chip');
    const n = this.entries().length;
    if (chip) chip.textContent = `${n} ${n === 1 ? 'player' : 'players'}`;
  }

  #paint() {
    const n = this.entries().length;
    this.#root.replaceChildren(
      h(
        'div',
        { class: 'flex items-center justify-between' },
        h('span', { class: 'text-sm text-muted' }, 'Players'),
        h('span', { class: 'chip tabular' }, `${n} ${n === 1 ? 'player' : 'players'}`),
      ),
      ...this.#rows.map((row, index) =>
        h(
          'div',
          { class: 'flex items-center gap-2' },
          h('input', {
            class: 'input w-16 text-center tabular',
            type: 'number',
            inputmode: 'numeric',
            min: 0,
            max: 99,
            value: row.number,
            placeholder: '#',
            'aria-label': `Shirt number, player ${index + 1}`,
            onInput: (e) => {
              row.number = e.target.value;
              this.#updateCount();
            },
          }),
          h('input', {
            class: 'input grow',
            value: row.name,
            placeholder: 'Name (optional)',
            'aria-label': `Name, player ${index + 1}`,
            onInput: (e) => {
              row.name = e.target.value;
            },
          }),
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
          onClick: () => {
            this.#rows.push({ key: uid(), number: String(this.#nextNumber()), name: '' });
            this.#paint();
            [...this.#root.querySelectorAll('input')].at(-1)?.focus();
          },
        },
        '+ Add player',
      ),
      h('span', { class: 'text-xs text-muted' }, 'At least 6 players. The first six start; you choose the lineup before each set.'),
    );
  }
}
