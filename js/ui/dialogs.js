import { h } from '../core/dom.js';
import { clockTime } from '../core/time.js';
import { MatchDetailsFields } from '../components/MatchDetailsFields.js';
import { GRADES, SIDES, SKILLS, otherSide } from '../models/constants.js';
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
    const bench = state.subOptions(side, outId);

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
                  team.marks(p) ? h('span', { class: 'text-xs text-side bold' }, team.marks(p)) : null,
                  p.name ? h('span', { class: 'text-xs truncate' }, p.name) : null,
                ),
              ),
            )
          : h('p', {}, 'Nobody available to come on.'),
      ),
    );
  }
}

/**
 * The toss. The winner picks one thing (to serve, to receive, or a side of the court) and
 * the other team picks the other: a side if the winner chose serve/receive, serve/receive
 * if the winner chose a side. The outcome is who serves first and who starts on the left.
 */
export class TossDialog {
  static open(controller) {
    const { match, state } = controller;
    const option = (value, label) => h('option', { value }, label);
    const select = (label, children) => h('select', { class: 'select', 'aria-label': label }, ...children);

    const winner = select('Toss winner', SIDES.map((side) => option(side, match.team(side).name)));
    const choice = select('Toss winner chooses', [
      option('serve', 'To serve'),
      option('receive', 'To receive'),
      option('left', 'The left court'),
      option('right', 'The right court'),
    ]);
    const other = select('Other team chooses', []);
    const otherLabel = h('span', { class: 'text-sm text-muted' });
    const outcome = h('p', { class: 'text-sm bold' });

    /** Turn the three controls into { serving, left }. */
    const decide = () => {
      const win = winner.value;
      const lose = otherSide(win);
      const first = choice.value;
      const second = other.value;
      if (first === 'serve' || first === 'receive') {
        const serving = first === 'serve' ? win : lose;
        return { serving, left: second === 'left' ? lose : win };
      }
      const left = first === 'left' ? win : lose;
      return { serving: second === 'serve' ? lose : win, left };
    };

    const update = () => {
      const sideChosen = choice.value === 'left' || choice.value === 'right';
      const wanted = sideChosen
        ? [option('serve', 'To serve'), option('receive', 'To receive')]
        : [option('left', 'The left court'), option('right', 'The right court')];
      const previous = other.value;
      const sameKind = [...other.options].some((o) => o.value === previous);
      other.replaceChildren(...wanted);
      if (touched && sameKind) {
        other.value = previous; // keep what the user picked
      } else {
        touched = false;
        // Untouched: preselect the answer that leaves the home team on the left.
        for (const o of other.options) {
          other.value = o.value;
          if (decide().left === 'home') break;
        }
      }
      otherLabel.textContent = `${match.team(otherSide(winner.value)).name} choose`;
      outcome.textContent = state.tossText(decide());
    };
    let touched = false;
    other.addEventListener('change', () => {
      touched = true;
    });
    [winner, choice, other].forEach((control) => control.addEventListener('change', update));
    update();

    const deciding = match.config.isDecidingSet(state.nextSetNumber);
    return Modal.open(deciding ? `Toss for the deciding set (set ${state.nextSetNumber})` : 'Toss', (close) =>
      h(
        'form',
        {
          class: 'flex col gap-3',
          onSubmit: (event) => {
            event.preventDefault();
            const { serving, left } = decide();
            if (controller.toss(winner.value, serving, left)) close();
          },
        },
        h('label', { class: 'flex col gap-1' }, h('span', { class: 'text-sm text-muted' }, 'Who won the toss?'), winner),
        h('label', { class: 'flex col gap-1' }, h('span', { class: 'text-sm text-muted' }, 'They choose'), choice),
        h('label', { class: 'flex col gap-1' }, otherLabel, other),
        outcome,
        h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, 'Record toss'),
      ),
    );
  }
}

/** The lineup phase: who starts where in the coming set (the set starts at the first whistle). The first server comes from the toss or alternates. */
export class LineupDialog {
  static open(controller) {
    const { match, state } = controller;
    const previous = state.current;
    const selects = { home: [], away: [] };

    const sideForm = (side) => {
      const team = match.team(side);
      const starting = previous ? previous.startLineups[side] : team.defaultLineup();
      return h(
        'fieldset',
        { class: `side-${side} border rounded p-3 flex col gap-2` },
        h('legend', { class: 'text-sm bold text-side px-2' }, team.name),
        ...starting.map((playerId, index) => {
          const select = h(
            'select',
            { class: 'select', 'aria-label': `${team.name} position ${index + 1}` },
            team.players.map((p) =>
              h('option', { value: p.id, selected: p.id === playerId }, [p.label, team.marks(p)].filter(Boolean).join(' · ')),
            ),
          );
          selects[side].push(select);
          return h(
            'label',
            { class: 'flex items-center gap-3' },
            h('span', { class: 'text-sm text-muted shrink-0 w-16' }, `Pos ${index + 1}`),
            select,
          );
        }),
      );
    };

    const firstServer = state.toss?.serving ?? (previous ? otherSide(previous.firstServer) : null);
    const sidesText = state.leftSide ? `${match.team(state.leftSide).name} start on the left.` : '';

    return Modal.open(`Lineup · set ${state.nextSetNumber}`, (close) =>
      h(
        'form',
        {
          class: 'flex col gap-3',
          onSubmit: (event) => {
            event.preventDefault();
            const lineups = Object.fromEntries(
              SIDES.map((side) => [side, selects[side].map((s) => s.value)]),
            );
            if (controller.lineup(lineups)) close();
          },
        },
        firstServer
          ? h('p', { class: 'text-sm bold' }, `${match.team(firstServer).name} serve first. ${sidesText}`)
          : null,
        h('p', { class: 'text-xs text-muted' }, 'Position 1 is the server. Order runs 1 to 6 in rotation order.'),
        sideForm('home'),
        sideForm('away'),
        h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, 'Confirm lineup'),
      ),
    );
  }
}

/** Date, venue and referee of a match. Shared info: both roles can fix it. */
export class SetRecapDialog {
  static open(match, number) {
    const recap = match.state.setRecap(number);
    if (!recap) return null;
    const names = { home: match.team('home').name, away: match.team('away').name };
    const minutes = recap.durationMs == null ? null : Math.max(1, Math.round(recap.durationMs / 60000));
    const row = (label, home, away) =>
      h(
        'div',
        { class: 'flex items-center justify-between gap-3 py-1 border-b' },
        h('span', { class: 'bold tabular side-home text-side' }, String(home)),
        h('span', { class: 'text-sm text-muted text-center grow' }, label),
        h('span', { class: 'bold tabular side-away text-side' }, String(away)),
      );
    return Modal.open(`Set ${number} recap`, (close) =>
      h(
        'div',
        { class: 'flex col gap-3', 'aria-label': 'Set recap' },
        h(
          'div',
          { class: `side-${recap.winner} flex col items-center gap-1 text-center` },
          h('span', { class: 'text-xs upper text-muted' }, 'Set won by'),
          h('span', { class: 'text-xl bold text-side' }, names[recap.winner]),
          h('span', { class: 'text-xl bold tabular' }, `${recap.score.home}–${recap.score.away}`),
          minutes != null
            ? h('span', { class: 'text-sm text-muted' }, `${clockTime(recap.startedAt)} – ${clockTime(recap.endedAt)} · ${minutes} min`)
            : null,
        ),
        h(
          'div',
          { class: 'flex items-center justify-between text-xs upper bold' },
          h('span', { class: 'side-home text-side truncate' }, names.home),
          h('span', { class: 'side-away text-side truncate' }, names.away),
        ),
        h(
          'div',
          { class: 'flex col' },
          row('Longest run', recap.longestRun.home, recap.longestRun.away),
          row('Biggest lead', recap.biggestLead.home, recap.biggestLead.away),
          row('Timeouts used', recap.timeouts.home, recap.timeouts.away),
          row('Substitutions', recap.subs.home, recap.subs.away),
        ),
        h('span', { class: 'text-sm text-muted text-center' }, `Lead changed ${recap.leadChanges} ${recap.leadChanges === 1 ? 'time' : 'times'}`),
        h('button', { class: 'btn btn-primary w-full', onClick: close }, 'Continue'),
      ),
    );
  }
}

export class MatchDetailsDialog {
  static open(controller) {
    const fields = new MatchDetailsFields(controller.match.details);
    return Modal.open('Match details', (close) =>
      h(
        'form',
        {
          class: 'flex col gap-3',
          onSubmit: (event) => {
            event.preventDefault();
            try {
              if (controller.updateDetails(fields.read())) close();
            } catch (error) {
              if (!(error instanceof DomainError)) throw error;
              Toast.error(error.message);
            }
          },
        },
        fields.render(),
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Save details'),
      ),
    );
  }
}

/** Free-text note into the match log, optionally about one player (e.g. an opposing hitter). */
export class NoteDialog {
  static open(controller, { placeholder = 'e.g. Their #9 hits cross-court', sides = SIDES } = {}) {
    const { match } = controller;
    const input = h('textarea', { class: 'textarea', placeholder, rows: 3 });
    const about = h(
      'select',
      { class: 'select', 'aria-label': 'About' },
      h('option', { value: '' }, 'Nobody in particular'),
      sides.map((side) =>
        h(
          'optgroup',
          { label: match.team(side).name },
          match.team(side).players.map((p) => h('option', { value: `${side}:${p.id}` }, p.label)),
        ),
      ),
    );
    return Modal.open('Add note', (close) =>
      h(
        'form',
        {
          class: 'flex col gap-3',
          onSubmit: (event) => {
            event.preventDefault();
            const [side, playerId] = about.value ? about.value.split(':') : [];
            if (controller.note(input.value, side ? { side, playerId } : {})) close();
          },
        },
        h('label', { class: 'flex col gap-1' }, h('span', { class: 'text-sm text-muted' }, 'About'), about),
        input,
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Save note'),
      ),
    );
  }
}

/** Scorer: pick who comes off, then hand over to the bench picker. */
export class ScorerSubPicker {
  static open(controller, side) {
    const team = controller.match.team(side);
    const onCourt = controller.state.current.lineups[side].map((id) => team.player(id));
    return Modal.open(`${team.name}: who comes off?`, (close) =>
      h(
        'div',
        { class: `side-${side} grid cols-3 gap-2` },
        onCourt.map((p) =>
          h(
            'button',
            {
              class: 'btn btn-side flex col',
              disabled: controller.state.isLocked(side, p.id),
              title: controller.state.isLocked(side, p.id) ? 'Already swapped this set' : null,
              onClick: () => {
                close();
                SubstitutionDialog.open(controller, side, p.id);
              },
            },
            h('span', { class: 'text-lg bold' }, String(p.number)),
            team.marks(p) ? h('span', { class: 'text-xs text-side bold' }, team.marks(p)) : null,
            p.name ? h('span', { class: 'text-xs truncate' }, p.name) : null,
            controller.state.isLocked(side, p.id) ? h('span', { class: 'slot-lock', 'aria-hidden': 'true' }, '🔒') : null,
          ),
        ),
      ),
    );
  }
}

/**
 * Coach: everything about one on-court player behind a single tap. Grade a touch
 * (0 to 3), substitute now, or queue a substitution for later.
 */
export class PlayerSheet {
  static open(controller, side, playerId) {
    const { match, state } = controller;
    const team = match.team(side);
    const player = team.player(playerId);
    const bench = state.subOptions(side, playerId);
    const used = state.current.subs[side];
    const limit = match.config.subsPerSet;
    const mine = state.scoutOf(playerId);

    return Modal.open(`${team.name} · ${team.describe(player)}`, (close) => {
      const scoutRow = ([skill, label]) =>
        h(
          'div',
          { class: 'flex items-center gap-2' },
          h(
            'span',
            { class: 'flex col shrink-0', style: 'width:5.5rem' },
            h('span', { class: 'text-sm bold' }, label),
            h('span', { class: 'text-xs text-muted tabular' }, mine[skill].count ? `${mine[skill].count} marks` : 'none yet'),
          ),
          h(
            'div',
            { class: 'grid cols-4 gap-2 grow' },
            GRADES.map((grade, value) =>
              h(
                'button',
                {
                  class: 'btn btn-side',
                  'aria-label': `${label} ${value} ${grade}`,
                  onClick: () => {
                    if (!controller.scout(side, playerId, skill, value)) return;
                    Toast.show(`${label} ${value} · ${player.label}`);
                    close();
                  },
                },
                String(value),
              ),
            ),
          ),
        );

      const benchGrid = (action, disabled = false) =>
        bench.length
          ? h(
              'div',
              { class: 'grid cols-3 gap-2' },
              bench.map((p) =>
                h(
                  'button',
                  { class: 'btn flex col', disabled, onClick: () => action(p) },
                  h('span', { class: 'text-lg bold' }, String(p.number)),
                  p.name ? h('span', { class: 'text-xs truncate' }, p.name) : null,
                ),
              ),
            )
          : h('p', { class: 'text-sm text-muted' }, 'Nobody available to come on.');

      const section = (title, hint, ...children) =>
        h(
          'section',
          { class: 'flex col gap-2' },
          h('h3', { class: 'text-xs upper text-muted bold' }, title),
          hint ? h('p', { class: 'text-xs text-muted' }, hint) : null,
          ...children,
        );

      return h(
        'div',
        { class: `side-${side} flex col gap-4` },
        section(
          'Scout',
          GRADES.map((g, i) => `${i} ${g}`).join(' · '),
          ...Object.entries(SKILLS).map(scoutRow),
        ),
        section(
          'Substitute now',
          `Substitutions used: ${used} of ${limit ?? 'unlimited'}`,
          state.isLocked(side, playerId)
            ? h('p', { class: 'text-sm text-muted' }, 'Already swapped this set: no further substitutions for this player.')
            : benchGrid((p) => controller.substitute(side, playerId, p.id) && close(), limit !== null && used >= limit),
        ),
        section(
          'Plan a substitution',
          'Queue it now, make it later from the Plan tab.',
          state.isLocked(side, playerId)
            ? h('p', { class: 'text-sm text-muted' }, 'Already swapped this set.')
            : benchGrid((p) => {
            if (!controller.planSub(side, playerId, p.id)) return;
            Toast.show('Substitution planned');
            close();
          }),
        ),
      );
    });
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
              Team.checkRoster(entries);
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

/** Coach: which of your players on court did it? Pick one, or skip. `onPick(playerId | null)`. */
export class PlayerPickDialog {
  static open(controller, side, title, onPick) {
    const { match, state } = controller;
    const team = match.team(side);
    const onCourt = state.current.lineups[side].map((id) => team.player(id));
    return Modal.open(title, (close) =>
      h(
        'div',
        { class: `side-${side} flex col gap-3` },
        h(
          'div',
          { class: 'grid cols-3 gap-2' },
          onCourt.map((p) =>
            h(
              'button',
              {
                class: 'btn btn-side flex col',
                onClick: () => {
                  close();
                  onPick(p.id);
                },
              },
              h('span', { class: 'text-lg bold' }, String(p.number)),
              p.name ? h('span', { class: 'text-xs truncate' }, p.name) : null,
            ),
          ),
        ),
        h(
          'button',
          {
            class: 'btn',
            onClick: () => {
              close();
              onPick(null);
            },
          },
          'Skip: no player',
        ),
      ),
    );
  }
}
