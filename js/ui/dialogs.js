import { h } from '../core/dom.js';
import { SIDES } from '../models/constants.js';
import { Team } from '../models/Team.js';
import { DomainError } from '../models/errors.js';
import { Modal } from './Modal.js';
import { Toast } from './Toast.js';

/** Pick a bench player to replace the tapped on-court player. */
export class SubstitutionDialog {
  static open(controller, side, outId) {
    const { match, state } = controller;
    const team = match.team(side);
    const out = team.player(outId);
    const used = state.current.subs[side];
    const max = match.config.subsPerSet;
    const bench = state.benchOf(side);

    return Modal.open(`${team.name}: replace ${out.label}`, (close) =>
      h(
        'div',
        { class: `side-${side} flex col gap-3` },
        h('p', { class: 'text-sm text-muted' }, `Substitutions used: ${used} of ${max ?? 'unlimited'}`),
        bench.length
          ? h(
              'div',
              { class: 'grid cols-3 gap-2' },
              bench.map((p) =>
                h(
                  'button',
                  {
                    class: 'btn btn-side flex col',
                    disabled: max !== null && used >= max,
                    onClick: () => controller.substitute(side, outId, p.id) && close(),
                  },
                  h('span', { class: 'text-lg bold' }, String(p.number)),
                  p.name ? h('span', { class: 'text-xs truncate' }, p.name) : null,
                ),
              ),
            )
          : h('p', {}, 'Nobody on the bench.'),
      ),
    );
  }
}

/** Coach's pre-set form: who starts where, and who serves first. */
export class LineupDialog {
  static open(controller) {
    const { match, state } = controller;
    const set = state.current;
    const defaultServer = set ? (set.firstServer === 'home' ? 'away' : 'home') : 'home';
    const selects = { home: [], away: [] };

    const sideForm = (side) => {
      const team = match.team(side);
      const current = set.startLineups[side];
      return h(
        'fieldset',
        { class: `side-${side} border rounded p-3 flex col gap-2` },
        h('legend', { class: 'text-sm bold text-side px-2' }, team.name),
        ...current.map((playerId, index) => {
          const select = h(
            'select',
            { class: 'select', 'aria-label': `${team.name} position ${index + 1}` },
            team.players.map((p) =>
              h('option', { value: p.id, selected: p.id === playerId }, p.label),
            ),
          );
          selects[side].push(select);
          return h(
            'label',
            { class: 'flex items-center gap-3' },
            h('span', { class: 'text-sm text-muted shrink-0', style: 'width:3.5rem' }, `Pos ${index + 1}`),
            select,
          );
        }),
      );
    };

    const server = h(
      'select',
      { class: 'select', 'aria-label': 'First server' },
      SIDES.map((side) =>
        h('option', { value: side, selected: side === defaultServer }, match.team(side).name),
      ),
    );

    return Modal.open(`Start set ${state.nextSetNumber}`, (close) =>
      h(
        'form',
        {
          class: 'flex col gap-3',
          onSubmit: (event) => {
            event.preventDefault();
            const lineups = Object.fromEntries(
              SIDES.map((side) => [side, selects[side].map((s) => s.value)]),
            );
            if (controller.startSet(server.value, lineups)) close();
          },
        },
        h('label', { class: 'flex col gap-1' }, h('span', { class: 'text-sm text-muted' }, 'First serve'), server),
        h('p', { class: 'text-xs text-muted' }, 'Position 1 is the server. Order runs 1 to 6 in rotation order.'),
        sideForm('home'),
        sideForm('away'),
        h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, `Start set ${state.nextSetNumber}`),
      ),
    );
  }
}

/** Free-text note into the match log. */
export class NoteDialog {
  static open(controller) {
    const input = h('textarea', { class: 'textarea', placeholder: 'e.g. Their #9 hits cross-court', rows: 3 });
    return Modal.open('Add note', (close) =>
      h(
        'form',
        {
          class: 'flex col gap-3',
          onSubmit: (event) => {
            event.preventDefault();
            if (controller.note(input.value)) close();
          },
        },
        input,
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Save note'),
      ),
    );
  }
}

/** Edit a team's roster as text, one "number name" per line. */
export class RosterDialog {
  static open(team, onSave) {
    const input = h('textarea', { class: 'textarea', rows: 12, value: team.rosterText });
    return Modal.open(`${team.name} roster`, (close) =>
      h(
        'form',
        {
          class: 'flex col gap-3',
          onSubmit: (event) => {
            event.preventDefault();
            try {
              const entries = Team.parseRoster(input.value);
              if (entries.length < 6) throw new DomainError('A roster needs at least 6 players');
              team.setRoster(entries);
              onSave(team);
              close();
            } catch (error) {
              if (!(error instanceof DomainError)) throw error;
              Toast.error(error.message);
            }
          },
        },
        h('p', { class: 'text-xs text-muted' }, 'One player per line: shirt number, then name. The first six start.'),
        input,
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Save roster'),
      ),
    );
  }
}
