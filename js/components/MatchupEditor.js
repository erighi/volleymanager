import { Component } from '../core/Component.js';
import { h } from '../core/dom.js';
import { Tournament } from '../models/Tournament.js';
import { Segmented } from './Segmented.js';

const MODES = [
  { id: 'auto', label: 'Round robin' },
  { id: 'custom', label: 'Choose matches' },
];

/**
 * The matches of a tournament, decided while creating it.
 *  - Round robin: previews the generated fixtures, updating as teams change.
 *  - Choose matches: an editable list of home/away pairs, pre-filled from the
 *    round robin the first time it is opened.
 * Teams are referenced by their stable key (see TeamListEditor), so renaming
 * a team keeps its matches. `pairs()` is null for round robin, otherwise
 * [[homeIndex, awayIndex], ...] into the non-empty team list.
 */
export class MatchupEditor extends Component {
  #root = h('section', { class: 'flex col gap-2' });
  #teams = [];
  #rows = []; // custom mode: [{ home: teamKey|'', away: teamKey|'' }]
  mode = 'auto';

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
    if (this.mode === 'auto') return null;
    const index = (key) => this.#teams.findIndex((t) => t.key === key);
    return this.#rows.map((row) => [index(row.home), index(row.away)]);
  }

  render() {
    this.#paint();
    return this.#root;
  }

  #roundRobinRows() {
    return Tournament.roundRobinPairs(this.#teams.length).map(({ home, away }) => ({
      home: this.#teams[home].key,
      away: this.#teams[away].key,
    }));
  }

  #name(key) {
    return this.#teams.find((t) => t.key === key)?.name ?? '?';
  }

  #setMode(mode) {
    this.mode = mode;
    if (mode === 'custom' && !this.#rows.length) this.#rows = this.#roundRobinRows();
    this.#paint();
  }

  #paint() {
    const count =
      this.mode === 'auto'
        ? Tournament.roundRobinPairs(this.#teams.length).length
        : this.#rows.length;

    this.#root.replaceChildren(
      h(
        'div',
        { class: 'flex items-center justify-between' },
        h('span', { class: 'text-sm text-muted' }, 'Matches'),
        h('span', { class: 'chip tabular' }, `${count} ${count === 1 ? 'match' : 'matches'}`),
      ),
      new Segmented({
        label: 'How matches are made',
        options: MODES,
        value: this.mode,
        onChange: (mode) => this.#setMode(mode),
      }).render(),
      this.mode === 'auto' ? this.#preview() : this.#editor(),
    );
  }

  #preview() {
    if (this.#teams.length < 2) {
      return h('p', { class: 'text-xs text-muted' }, 'Add at least 2 teams to see the matches.');
    }
    const rows = this.#roundRobinRows();
    const rounds = Tournament.roundRobinPairs(this.#teams.length);
    const byRound = new Map();
    rounds.forEach(({ round }, i) => {
      if (!byRound.has(round)) byRound.set(round, []);
      byRound.get(round).push(rows[i]);
    });
    return h(
      'div',
      { class: 'flex col gap-2' },
      ...[...byRound].map(([round, list]) =>
        h(
          'div',
          { class: 'card p-3 flex col gap-1' },
          h('h3', { class: 'text-xs text-muted upper' }, `Round ${round}`),
          ...list.map((row) =>
            h(
              'span',
              { class: 'text-sm truncate' },
              h('span', { class: 'bold' }, this.#name(row.home)),
              ' vs ',
              h('span', { class: 'bold' }, this.#name(row.away)),
            ),
          ),
        ),
      ),
      h('span', { class: 'text-xs text-muted' }, 'Every team plays every other team once.'),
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
        : h('p', { class: 'text-xs text-muted' }, 'No matches yet. Add one below.'),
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
        h(
          'button',
          {
            class: 'btn btn-sm grow',
            type: 'button',
            onClick: () => {
              this.#rows = this.#roundRobinRows();
              this.#paint();
            },
          },
          'Reset to round robin',
        ),
      ),
    );
  }
}
