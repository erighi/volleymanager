import { h } from '../core/dom.js';
import { uid } from '../core/uid.js';
import { Component } from '../core/Component.js';

/**
 * Editable list of team names: one input per team, add and remove buttons,
 * and a live count. `names()` returns the non-empty names in order.
 */
export class TeamListEditor extends Component {
  #rows;
  #root = h('section', { class: 'flex col gap-2' });

  /** `onChange(entries)` fires on every edit, add and remove. */
  constructor(initial = ['', ''], { min = 2, onChange = () => {}, library = [] } = {}) {
    super();
    this.min = min;
    this.library = library; // Team[] the user can add with their roster
    this.onChange = onChange;
    this.#rows = (initial.length ? initial : ['']).map((name) => ({ key: uid(), name }));
  }

  /** Non-empty teams in order: [{ key, name, team? }]. Keys survive renames; `team` is set for library teams. */
  entries() {
    return this.#rows
      .map(({ key, name, team }) => ({ key, name: name.trim(), team }))
      .filter((r) => r.name);
  }

  names() {
    return this.entries().map((r) => r.name);
  }

  render() {
    this.#paint();
    return this.#root;
  }

  #paint() {
    const count = this.names().length;
    this.#root.replaceChildren(
      h(
        'div',
        { class: 'flex items-center justify-between' },
        h('span', { class: 'text-sm text-muted' }, 'Teams'),
        h('span', { class: 'chip tabular' }, `${count} ${count === 1 ? 'team' : 'teams'}`),
      ),
      ...this.#rows.map(({ name, team }, index) =>
        h(
          'div',
          { class: 'flex items-center gap-2' },
          h('span', { class: 'text-xs text-muted tabular w-6 shrink-0' }, `${index + 1}.`),
          h('input', {
            class: 'input grow',
            value: name,
            readonly: Boolean(team),
            title: team ? 'From your teams: edit it under Teams' : null,
            placeholder: `Team ${index + 1}`,
            'aria-label': `Team ${index + 1}`,
            onInput: (e) => {
              this.#rows[index].name = e.target.value;
              this.#updateCount();
              this.onChange(this.entries());
            },
          }),
          h(
            'button',
            {
              class: 'btn btn-sm',
              type: 'button',
              'aria-label': `Remove team ${index + 1}`,
              disabled: this.#rows.length <= 1,
              onClick: () => {
                this.#rows.splice(index, 1);
                this.#paint();
                this.onChange(this.entries());
              },
            },
            '✕',
          ),
        ),
      ),
      this.#libraryPicker(),
      h(
        'button',
        {
          class: 'btn btn-sm',
          type: 'button',
          onClick: () => {
            this.#rows.push({ key: uid(), name: '' });
            this.#paint();
            this.onChange(this.entries());
            [...this.#root.querySelectorAll('input')].at(-1)?.focus();
          },
        },
        '+ Add team',
      ),
      h('span', { class: 'text-xs text-muted' }, `At least ${this.min} teams, each with a different name.`),
    );
  }

  /** "Add from my teams" dropdown, listing library teams not yet in the list. */
  #libraryPicker() {
    const used = new Set(this.#rows.map((r) => r.team?.id).filter(Boolean));
    const usedNames = new Set(this.names().map((n) => n.toLowerCase()));
    const available = this.library.filter((t) => !used.has(t.id) && !usedNames.has(t.name.toLowerCase()));
    if (!available.length) return null;
    return h(
      'select',
      {
        class: 'select',
        'aria-label': 'Add from my teams',
        onChange: (e) => {
          const team = this.library.find((t) => t.id === e.target.value);
          if (!team) return;
          // Fill the first empty row, otherwise append.
          const empty = this.#rows.find((r) => !r.name.trim() && !r.team);
          const row = empty ?? { key: uid(), name: '' };
          Object.assign(row, { name: team.name, team });
          if (!empty) this.#rows.push(row);
          this.#paint();
          this.onChange(this.entries());
        },
      },
      h('option', { value: '' }, 'Add from my teams…'),
      available.map((t) => h('option', { value: t.id }, `${t.name} (${t.players.length} players)`)),
    );
  }

  #updateCount() {
    const chip = this.#root.querySelector('.chip');
    const n = this.names().length;
    if (chip) chip.textContent = `${n} ${n === 1 ? 'team' : 'teams'}`;
  }
}
