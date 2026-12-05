import { Component } from '../core/Component.js';
import { h } from '../core/dom.js';
import { uid } from '../core/uid.js';
import { POSITIONS } from '../models/constants.js';
import { DomainError } from '../models/errors.js';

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

  /** @param {Team|null} team the team being edited. @param {PlayerLibrary} library */
  constructor(team, library) {
    super();
    this.library = library;
    this.#load(team);
  }

  #load(team) {
    this.#rows = (team?.players ?? []).map((p) => ({
      key: uid(),
      playerId: p.id,
      number: String(p.number),
      position: p.position ?? '',
      captain: team.captainId === p.id,
    }));
  }

  /** Start from another team's roster (the coach picked a saved team); null empties the list. */
  setTeam(team) {
    this.#load(team);
    this.#paint();
  }

  entries() {
    return this.#rows.map((r) => ({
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

  #nextNumber() {
    const used = this.#rows.map((r) => Number(r.number)).filter(Number.isInteger);
    return used.length ? Math.max(...used) + 1 : 1;
  }

  #add(playerId) {
    this.#rows.push({ key: uid(), playerId, number: String(this.#nextNumber()), position: '', captain: false });
    this.#paint();
  }

  #paint() {
    const n = this.#rows.length;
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

    this.#root.replaceChildren(
      h(
        'div',
        { class: 'flex items-center justify-between' },
        h('span', { class: 'text-sm text-muted' }, 'Players in this team'),
        h('span', { class: 'chip tabular' }, `${n} ${n === 1 ? 'player' : 'players'}`),
      ),
      ...this.#rows.map((row, index) =>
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
              min: 0,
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
          disabled: !free.length,
          onClick: () => this.#add(free[0].id),
        },
        free.length ? '+ Add a player from my players' : 'Everyone in your players is already here',
      ),
      h(
        'div',
        { class: 'flex items-center gap-2' },
        newName,
        h('button', { class: 'btn btn-sm', type: 'button', onClick: create }, 'Create and add'),
      ),
      h('span', { class: 'text-xs text-muted' }, 'At least 6 players, each with a position: S setter, O opposite, H outside hitter, M middle, L libero (at most 2). Mark one captain (the round button). The first six start; you choose the lineup before each set. A player can be in several teams.'),
    );
  }
}
