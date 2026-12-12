import { Component } from '../core/Component.js';
import { h } from '../core/dom.js';

/**
 * The matches of a tournament, chosen by its organiser while creating it: an editable list of
 * home/away pairs. Nothing is generated (no rounds, no groups); the list starts empty.
 * Teams are referenced by their stable key (see TeamListEditor), so renaming a team keeps its
 * matches. `pairs()` is [[homeIndex, awayIndex], ...] into the non-empty team list.
 */
export class MatchupEditor extends Component {
  #root = h('section', { class: 'flex col gap-2' });
  #teams = [];
  #rows = []; // [{ home: teamKey|'', away: teamKey|'' }]

  constructor(teams = []) {
    super();
    this.#teams = teams;
  }

  /** Called by the parent whenever the team list changes. */
  setTeams(teams) {
    this.#teams = teams;
    const known = new Set(teams.map((t) => t.key));
    for (const row of this.#rows) {
      if (!known.has(row.home)) row.home = '';
      if (!known.has(row.away)) row.away = '';
    }
    this.#paint();
  }

  pairs() {
    const index = (key) => this.#teams.findIndex((t) => t.key === key);
    return this.#rows.map((row) => [index(row.home), index(row.away)]);
  }

  render() {
    this.#paint();
    return this.#root;
  }

  #paint() {
    const count = this.#rows.length;

    this.#root.replaceChildren(
      h(
        'div',
        { class: 'flex items-center justify-between' },
        h('span', { class: 'text-sm text-muted' }, 'Matches'),
        h('span', { class: 'chip tabular' }, `${count} ${count === 1 ? 'match' : 'matches'}`),
      ),
      this.#editor(),
    );
  }

  #select(row, field, label) {
    return h(
      'select',
      {
        class: 'select grow',
        'aria-label': label,
        onChange: (e) => {
          row[field] = e.target.value;
        },
      },
      h('option', { value: '', selected: !row[field] }, label),
      this.#teams.map((t) => h('option', { value: t.key, selected: t.key === row[field] }, t.name)),
    );
  }

  #editor() {
    return h(
      'div',
      { class: 'flex col gap-2' },
      this.#rows.length
        ? null
        : h('p', { class: 'text-xs text-muted' }, 'No matches yet. Add the matches you want to play: you decide who plays whom.'),
      ...this.#rows.map((row, index) =>
        h(
          'div',
          { class: 'flex items-center gap-2' },
          h('span', { class: 'text-xs text-muted tabular w-6 shrink-0' }, `${index + 1}.`),
          this.#select(row, 'home', `Home ${index + 1}`),
          h('span', { class: 'text-xs text-muted' }, 'vs'),
          this.#select(row, 'away', `Away ${index + 1}`),
          h(
            'button',
            {
              class: 'btn btn-sm',
              type: 'button',
              'aria-label': `Remove match ${index + 1}`,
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
        'div',
        { class: 'flex gap-2' },
        h(
          'button',
          {
            class: 'btn btn-sm grow',
            type: 'button',
            onClick: () => {
              this.#rows.push({ home: '', away: '' });
              this.#paint();
            },
          },
          '+ Add match',
        ),
      ),
    );
  }
}
