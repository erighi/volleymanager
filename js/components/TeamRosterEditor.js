import { Component } from '../core/Component.js';
import { cx, h } from '../core/dom.js';
import { uid } from '../core/uid.js';
import { MAX_LIBEROS, MAX_PLAYERS, MAX_ROSTER, POSITIONS } from '../models/constants.js';
import { DomainError } from '../models/errors.js';
import { LibraryPlayer } from '../models/LibraryPlayer.js';

/**
 * A team's roster: players picked from the player library, each with a shirt number and a
 * position (S, O, H, M, L) for this team, and one appointed captain. A new person can be
 * created on the spot (it goes into the library too).
 * `entries()` returns [{ playerId, number, name, position, captain }] for Team.checkRoster
 * and Team.checkCoachRoster.
 */
export class TeamRosterEditor extends Component {
  #root = h('section', { class: 'flex col gap-2' });
  #rows;
  #group = `captain-${uid()}`; // one radio group per editor, so two editors on a page stay independent

  /**
   * @param {Team|null} team the team being edited. @param {PlayerLibrary} library
   * @param {{ selectable?: boolean }} options `selectable` shows the squad as a table with a tick per
   * player (the match form): only ticked players are in the roster.
   */
  constructor(team, library, { selectable = false } = {}) {
    super();
    this.library = library;
    this.selectable = selectable;
    this.#load(team);
  }

  #load(team) {
    this.#rows = (team?.players ?? []).map((p) => ({
      key: uid(),
      playerId: p.id,
      number: String(p.number),
      position: p.position ?? '',
      captain: team.captainId === p.id,
      selected: true,
    }));
  }

  /** Start from another team's roster (the coach picked a saved team); null empties the list. */
  setTeam(team) {
    this.#load(team);
    this.#paint();
  }

  /** The rows that count: all of them, or just the ticked ones in a selectable roster. */
  #chosen() {
    return this.#rows.filter((r) => r.selected !== false);
  }

  entries() {
    return this.#chosen().map((r) => ({
      playerId: r.playerId,
      number: r.number.trim() === '' ? NaN : Number(r.number),
      name: this.library.get(r.playerId)?.name ?? '',
      position: r.position,
      captain: r.captain,
    }));
  }

  render() {
    this.#paint();
    return this.#root;
  }

  #unused() {
    const used = new Set(this.#rows.map((r) => r.playerId));
    return this.library.sorted().filter((p) => !used.has(p.id));
  }

  /** "9 players + 1 libero": the roster is up to 12 players plus 2 liberos. */
  #count() {
    const rows = this.#chosen();
    const liberos = rows.filter((r) => r.position === 'L').length;
    const players = rows.length - liberos;
    return `${players} ${players === 1 ? 'player' : 'players'} + ${liberos} ${liberos === 1 ? 'libero' : 'liberos'}`;
  }

  /** The squad as a table: tick the players who are in this match's roster. */
  #table() {
    if (!this.#rows.length) return h('p', { class: 'text-sm text-muted' }, 'Pick a team to see its players, or add players below.');
    const all = this.#rows.every((r) => r.selected);
    return h(
      'table',
      { class: 'table', 'aria-label': 'Squad' },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          h(
            'th',
            {},
            h('input', {
              type: 'checkbox',
              checked: all,
              'aria-label': 'Select all players',
              onChange: (e) => {
                this.#rows.forEach((r) => (r.selected = e.target.checked));
                this.#paint();
              },
            }),
          ),
          h('th', {}, '#'),
          h('th', {}, 'Player'),
          h('th', {}, 'Pos'),
          h('th', {}, 'Capt.'),
        ),
      ),
      h(
        'tbody',
        {},
        this.#rows.map((row) => {
          const name = this.library.get(row.playerId)?.name ?? '';
          return h(
            'tr',
            { class: cx(!row.selected && 'text-muted') },
            h(
              'td',
              {},
              h('input', {
                type: 'checkbox',
                checked: row.selected,
                'aria-label': `Include ${name}`,
                onChange: (e) => {
                  row.selected = e.target.checked;
                  if (!row.selected) row.captain = false;
                  this.#paint();
                },
              }),
            ),
            h(
              'td',
              {},
              h('input', {
                class: 'input w-16 text-center tabular',
                type: 'number',
                inputmode: 'numeric',
                min: 1,
                max: 99,
                value: row.number,
                disabled: !row.selected,
                'aria-label': `Shirt number of ${name}`,
                onInput: (e) => {
                  row.number = e.target.value;
                },
              }),
            ),
            h('td', {}, name),
            h(
              'td',
              {},
              h(
                'select',
                {
                  class: 'select',
                  disabled: !row.selected,
                  'aria-label': `Position of ${name}`,
                  onChange: (e) => {
                    row.position = e.target.value;
                    this.#paint();
                  },
                },
                h('option', { value: '' }, '–'),
                Object.keys(POSITIONS).map((code) => h('option', { value: code, selected: code === row.position }, code)),
              ),
            ),
            h(
              'td',
              {},
              h('input', {
                type: 'radio',
                name: this.#group,
                checked: row.captain,
                disabled: !row.selected || row.position === 'L',
                'aria-label': `Captain: ${name}`,
                onChange: () => {
                  this.#rows.forEach((r) => (r.captain = r === row));
                },
              }),
            ),
          );
        }),
      ),
    );
  }

  #nextNumber() {
    const used = this.#rows.map((r) => Number(r.number)).filter(Number.isInteger);
    return used.length ? Math.max(...used) + 1 : 1;
  }

  /** Add a library player. Their default shirt number and first position pre-fill the row. */
  #addRow(playerId) {
    const known = this.library.get(playerId);
    const taken = new Set(this.#rows.map((r) => Number(r.number)));
    const number = known?.number != null && !taken.has(known.number) ? known.number : this.#nextNumber();
    this.#rows.push({ key: uid(), playerId, number: String(number), position: known?.positions?.[0] ?? '', captain: false, selected: true });
  }

  #add(playerId) {
    this.#addRow(playerId);
    this.#paint();
  }

  /** Add a pasted list ("7 Anna Lopez S,O" per line): new people join the library, known names are reused. */
  #addList(text) {
    const wanted = LibraryPlayer.parseList(text);
    if (this.#chosen().length + wanted.length > MAX_ROSTER) {
      throw new DomainError(`A roster has at most ${MAX_PLAYERS} players plus ${MAX_LIBEROS} liberos (${MAX_ROSTER})`);
    }
    for (const entry of wanted) {
      const existing = this.library.all().find((p) => p.name.toLowerCase() === entry.name.toLowerCase());
      if (existing && this.#rows.some((r) => r.playerId === existing.id)) {
        throw new DomainError(`${existing.name} is already in this team`);
      }
    }
    for (const entry of wanted) {
      const existing = this.library.all().find((p) => p.name.toLowerCase() === entry.name.toLowerCase());
      const player = existing ?? this.library.add(entry.name, { number: entry.number, positions: entry.positions });
      this.#addRow(player.id);
      const row = this.#rows.at(-1);
      // What was typed on this line wins over the player's saved defaults.
      if (entry.number !== null && !this.#rows.some((r) => r !== row && Number(r.number) === entry.number)) row.number = String(entry.number);
      if (entry.positions.length) row.position = entry.positions[0];
    }
    this.#paint();
  }

  #paint() {
    const full = this.#chosen().length >= MAX_ROSTER;
    const everyone = this.library.sorted();
    const taken = (id, row) => this.#rows.some((r) => r !== row && r.playerId === id);
    const free = this.#unused();
    const newName = h('input', { class: 'input grow', placeholder: 'New player name', 'aria-label': 'New player name' });
    const create = () => {
      try {
        this.#add(this.library.add(newName.value).id);
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        newName.setCustomValidity(error.message);
        newName.reportValidity();
        newName.setCustomValidity('');
      }
    };

    const list = h('textarea', {
      class: 'textarea',
      rows: '4',
      placeholder: '7 Anna Lopez S\n12 Bea Cruz O,H\n1 Dana L',
      'aria-label': 'List of players to add',
    });
    const addList = () => {
      try {
        this.#addList(list.value);
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        list.setCustomValidity(error.message);
        list.reportValidity();
        list.setCustomValidity('');
      }
    };

    this.#root.replaceChildren(
      h(
        'div',
        { class: 'flex items-center justify-between' },
        h('span', { class: 'text-sm text-muted' }, 'Players in this team'),
        h('span', { class: 'chip tabular' }, this.#count()),
      ),
      this.selectable ? this.#table() : null,
      ...(this.selectable ? [] : this.#rows).map((row, index) =>
        h(
          'div',
          { class: 'flex col gap-2 border-b py-2' },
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
            h(
              'select',
              {
                class: 'select grow',
                'aria-label': `Player ${index + 1}`,
                onChange: (e) => {
                  row.playerId = e.target.value;
                  this.#paint();
                },
              },
              everyone.map((p) =>
                h('option', { value: p.id, selected: p.id === row.playerId, disabled: taken(p.id, row) }, p.name),
              ),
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
          h(
            'div',
            { class: 'flex items-center gap-3' },
            h(
              'select',
              {
                class: 'select grow',
                'aria-label': `Position, player ${index + 1}`,
                onChange: (e) => {
                  row.position = e.target.value;
                },
              },
              h('option', { value: '' }, 'Position…'),
              Object.entries(POSITIONS).map(([code, label]) =>
                h('option', { value: code, selected: code === row.position }, `${code} · ${label}`),
              ),
            ),
            h(
              'label',
              { class: 'flex items-center gap-2 text-sm' },
              h('input', {
                type: 'radio',
                name: this.#group,
                checked: row.captain,
                'aria-label': `Captain: player ${index + 1}`,
                onChange: () => {
                  this.#rows.forEach((r) => (r.captain = r === row));
                },
              }),
              'Captain',
            ),
          ),
        ),
      ),
      h(
        'button',
        {
          class: 'btn btn-sm',
          type: 'button',
          disabled: !free.length || full,
          onClick: () => this.#add(free[0].id),
        },
        full ? `Roster is full (${MAX_PLAYERS} players + ${MAX_LIBEROS} liberos)` : free.length ? '+ Add a player from my players' : 'Everyone in your players is already here',
      ),
      h(
        'div',
        { class: 'flex items-center gap-2' },
        newName,
        h('button', { class: 'btn btn-sm', type: 'button', onClick: create }, 'Create and add'),
      ),
      h(
        'details',
        { class: 'flex col gap-2' },
        h('summary', { class: 'text-sm bold' }, 'Add a list of players'),
        h(
          'span',
          { class: 'text-xs text-muted' },
          'One player per line: shirt number, name, positions (S O H M L, several with a comma). Number and positions are optional. New names join your players.',
        ),
        list,
        h('button', { class: 'btn btn-sm', type: 'button', disabled: full, onClick: addList }, 'Add these players'),
      ),
      h('span', { class: 'text-xs text-muted' }, 'At least 6 players, each with a position: S setter, O opposite, H outside hitter, M middle, L libero (at most 2). A roster is up to 12 players plus 2 liberos. Mark one captain (the round button). The first six players who are not liberos start; you choose the lineup before each set (a libero cannot start). A player can be in several teams.'),
    );
  }
}
