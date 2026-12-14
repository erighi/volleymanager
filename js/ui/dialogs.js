import { cx, h } from '../core/dom.js';
import { clockTime } from '../core/time.js';
import { ScoreSheet } from '../components/ScoreSheet.js';
import { SignaturePad } from '../components/SignaturePad.js';
import { MatchDetailsFields } from '../components/MatchDetailsFields.js';
import { Court } from '../components/Court.js';
import { pie } from '../components/Pie.js';
import { Selection } from '../core/Selection.js';
import { cardIcon } from '../components/CardIcon.js';
import { COURT_LAYOUT, EARLY_REASONS, FORMATIONS, GHOST_ID, SANCTIONS, SANCTION_RULES, LEVELS, LINEUP_PATTERNS, SIDES, SKILLS, otherSide } from '../models/constants.js';
import { withGhost } from '../models/rotation.js';
import { Team } from '../models/Team.js';
import { DomainError } from '../models/errors.js';
import { Modal } from './Modal.js';
import { Toast } from './Toast.js';

/** Pick a bench player to replace the tapped on-court player. */
/**
 * Make a substitution. When the player leaving is the captain on court, the team needs a captain on court
 * again: the coach is asked who it is (one of the six players on court after the change, not the libero)
 * before the substitution is recorded. `done` runs once it has been recorded.
 */
export function substituteWithCaptain(controller, side, outId, inId, { planId = null, done = () => {} } = {}) {
  const { match, state } = controller;
  // nobody to appoint unless the captain on court leaves, and the team captain coming back is captain again
  if (!state.current || state.captainOnCourt(side) !== outId || inId === match.team(side).captainId) {
    if (controller.substitute(side, outId, inId, planId)) {
      done();
      return true;
    }
    return false;
  }
  const team = match.team(side);
  const options = state.current.lineups[side].map((id) => (id === outId ? inId : id)).filter((id) => team.player(id)?.position !== 'L' && id !== GHOST_ID);
  Modal.open(`${team.name}: captain on court`, (close) =>
    h(
      'div',
      { class: `side-${side} flex col gap-3`, 'aria-label': 'Appoint the captain on court' },
      h('p', { class: 'text-sm' }, `${team.player(outId).label} is the captain on court and leaves. Who is the captain on court now?`),
      h(
        'div',
        { class: 'grid cols-3 gap-2' },
        options.map((id) => {
          const player = team.player(id);
          return h(
            'button',
            {
              type: 'button',
              class: 'btn btn-side flex col',
              'aria-label': `Captain ${player.label}`,
              onClick: () => {
                if (!controller.substitute(side, outId, inId, planId, id)) return;
                close();
                done();
              },
            },
            h('span', { class: 'text-lg bold' }, String(player.number)),
            player.name ? h('span', { class: 'text-xs truncate' }, player.name) : null,
          );
        }),
      ),
    ),
  );
  return false;
}

export class SubstitutionDialog {
  static open(controller, side, outId) {
    const { match, state } = controller;
    const team = match.team(side);
    const out = team.player(outId);
    const used = state.current.subs[side];
    const max = match.config.subsPerSet;
    const bench = state.subOptions(side, outId);

    // the team's pie shows who is going off; the players who can come on are a vertical column beside it
    const selection = new Selection();
    selection.toggle(side, outId);
    const benchColumn = (close) =>
      bench.length
        ? h(
            'div',
            { class: 'bench-column flex col gap-2', 'aria-label': 'Players who can come on' },
            bench.map((p) =>
              h(
                'button',
                {
                  class: 'btn btn-side flex col',
                  disabled: max !== null && used >= max,
                  onClick: () => substituteWithCaptain(controller, side, outId, p.id, { done: close }),
                },
                h('span', { class: 'text-lg bold' }, String(p.number)),
                team.marks(p) ? h('span', { class: 'text-xs text-side bold' }, team.marks(p)) : null,
                p.name ? h('span', { class: 'text-xs truncate' }, p.name) : null,
              ),
            ),
          )
        : h('p', { class: 'text-sm' }, state.isLocked(side, outId) ? `${out.label} has already been swapped this set.` : 'Nobody available to come on.');

    return Modal.open(`${team.name}: replace ${out.label}`, (close) =>
      h(
        'div',
        { class: `side-${side} flex col gap-3` },
        h('p', { class: 'text-sm text-muted' }, `Substitutions used: ${used} of ${max ?? 'unlimited'}`),
        // pie and bench are one group, centred: the list sits right against the pie, not at the far edge of the dialog
        h('div', { class: 'flex gap-2 items-center justify-center' }, h('div', { class: 'sub-court' }, new Court({ match, side, selection }).render()), benchColumn(close)),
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
    const label = (side) => match.team(side).name;
    const CHOICES = {
      serve: 'To serve',
      receive: 'To receive',
      left: 'The left court',
      right: 'The right court',
    };

    // What has been picked so far; `second` is null until the user touches it. Opening the dialog again before the set starts
    // changes the toss that was recorded, so it starts from that one.
    const current = state.toss;
    const picked = current
      ? { winner: current.winner, first: current.serving === current.winner ? 'serve' : 'receive', second: current.left === otherSide(current.winner) ? 'left' : 'right' }
      : { winner: 'home', first: 'serve', second: null };
    const groups = {
      winner: h('div'),
      first: h('div'),
      second: h('div'),
    };
    const otherLabel = h('span', { class: 'text-sm text-muted' });
    const outcome = h('p', { class: 'text-sm bold' });

    /** The options the other team can choose from, given the winner's choice. */
    const secondOptions = () => (picked.first === 'left' || picked.first === 'right' ? ['serve', 'receive'] : ['left', 'right']);

    /** Turn the picks into { serving, left }. */
    const decide = (second) => {
      const win = picked.winner;
      const lose = otherSide(win);
      if (picked.first === 'serve' || picked.first === 'receive') {
        const serving = picked.first === 'serve' ? win : lose;
        return { serving, left: second === 'left' ? lose : win };
      }
      const left = picked.first === 'left' ? win : lose;
      return { serving: second === 'serve' ? lose : win, left };
    };

    /** A row of buttons: one is chosen. */
    const choices = (aria, options, value, onPick) =>
      h(
        'div',
        { class: 'seg seg-wrap', role: 'radiogroup', 'aria-label': aria },
        options.map(({ id, text }) =>
          h(
            'button',
            {
              class: 'seg-item',
              type: 'button',
              role: 'radio',
              'aria-checked': id === value ? 'true' : 'false',
              onClick: () => onPick(id),
            },
            text,
          ),
        ),
      );

    const update = () => {
      const options = secondOptions();
      if (!options.includes(picked.second)) {
        // Untouched (or no longer valid): preselect the answer that leaves the home team on the left.
        picked.second = options.find((o) => decide(o).left === 'home') ?? options[0];
      }
      groups.winner.replaceChildren(
        choices('Toss winner', SIDES.map((side) => ({ id: side, text: label(side) })), picked.winner, (id) => {
          picked.winner = id;
          picked.second = null;
          update();
        }),
      );
      groups.first.replaceChildren(
        choices(
          'Toss winner chooses',
          Object.entries(CHOICES).map(([id, text]) => ({ id, text })),
          picked.first,
          (id) => {
            const kindChanged = (id === 'left' || id === 'right') !== (picked.first === 'left' || picked.first === 'right');
            picked.first = id;
            if (kindChanged) picked.second = null;
            update();
          },
        ),
      );
      groups.second.replaceChildren(
        choices('Other team chooses', options.map((id) => ({ id, text: CHOICES[id] })), picked.second, (id) => {
          picked.second = id;
          update();
        }),
      );
      otherLabel.textContent = `${label(otherSide(picked.winner))} choose`;
      outcome.textContent = state.tossText(decide(picked.second));
    };
    update();

    const deciding = match.config.isDecidingSet(state.nextSetNumber);
    return Modal.open(current ? 'Change the toss' : deciding ? `Toss for the deciding set (set ${state.nextSetNumber})` : 'Toss', (close) =>
      h(
        'form',
        {
          class: 'flex col gap-3',
          onSubmit: (event) => {
            event.preventDefault();
            const { serving, left } = decide(picked.second);
            if (controller.toss(picked.winner, serving, left)) close();
          },
        },
        h('div', { class: 'flex col gap-1' }, h('span', { class: 'text-sm text-muted' }, 'Who won the toss?'), groups.winner),
        h('div', { class: 'flex col gap-1' }, h('span', { class: 'text-sm text-muted' }, 'They choose'), groups.first),
        h('div', { class: 'flex col gap-1' }, otherLabel, groups.second),
        outcome,
        h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, current ? 'Save toss' : 'Record toss'),
      ),
    );
  }
}

/** The lineup phase: who starts where in the coming set (the set starts at the first whistle). The first server comes from the toss or alternates. */
/** A row of buttons for the team's formation (5-1, 4-2, 6-2, None). `onPick` gets the chosen key. */
export function formationChoices(current, onPick) {
  const root = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Formation' });
  const paint = (value) =>
    root.replaceChildren(
      ...Object.entries(FORMATIONS).map(([key, text]) =>
        h(
          'button',
          {
            class: 'seg-item',
            type: 'button',
            role: 'radio',
            'aria-checked': key === value ? 'true' : 'false',
            onClick: () => {
              paint(key);
              onPick(key);
            },
          },
          text,
        ),
      ),
    );
  paint(current);
  return root;
}

/** Change the formation of a team while the match runs. */
export class FormationDialog {
  static open(controller, side) {
    const { match, state } = controller;
    return Modal.open(`${match.team(side).name}: formation`, (close) =>
      h(
        'div',
        { class: 'flex col gap-3' },
        h('p', { class: 'text-sm text-muted' }, 'The system of play your team is using now.'),
        formationChoices(state.formation[side], (key) => {
          if (controller.setFormation(side, key)) close();
        }),
      ),
    );
  }
}

export class LineupDialog {
  /**
   * `sides` are the teams whose lineup is asked for. The others keep the default (or last set's) lineup.
   * Each team is a small court with the six positions where they stand: tap a position, then tap a
   * player from the bench to put them there, or tap a second position to swap the two.
   */
  static open(controller, { sides = SIDES, withFormation = false } = {}) {
    const { match, state } = controller;
    const previous = state.current;
    const chosen = { home: [], away: [] }; // the six player ids per side, position 1 first
    const redraw = {}; // side -> () => void
    // A lineup that is already confirmed (waiting for the first whistle) can be changed: the dialog starts from it.
    const pending = state.pendingLineups;
    const gameCaptain = pending
      ? { home: state.pendingCaptains.home, away: state.pendingCaptains.away }
      : { home: previous?.gameCaptains?.home ?? null, away: previous?.gameCaptains?.away ?? null }; // appointed when the team captain is not on court
    const captainIn = (side) => Boolean(match.team(side).captainId && chosen[side].includes(match.team(side).captainId));
    const needsCaptain = (side) => sides.includes(side) && !captainIn(side) && !(gameCaptain[side] && chosen[side].includes(gameCaptain[side]));
    const incomplete = (side) => sides.includes(side) && chosen[side].some((id) => !id); // an empty position
    let confirmButton = null;
    const updateConfirm = () => {
      if (confirmButton) confirmButton.disabled = SIDES.some((side) => needsCaptain(side) || incomplete(side));
    };
    // a player who left the match (5 player rule) cannot start again: the team starts the next set with five and the ghost
    const startingFor = (side) => {
      if (!previous) return match.team(side).defaultLineup();
      let lineup = previous.startLineups[side];
      for (const id of lineup) if (state.out[side].has(id)) lineup = withGhost(lineup, id);
      return lineup;
    };
    // The first set starts with an empty pie: the scorer or coach places every player. Later sets start from last set's lineup,
    // which can be cleared with one button.
    const initialFor = (side) => (pending ? [...pending[side]] : previous ? startingFor(side) : Array(6).fill(null));
    const firstServer = state.toss?.serving ?? (previous ? otherSide(previous.firstServer) : null);

    const formations = { ...state.formation };

    /** Formation buttons plus a lineup suggestion from the players' positions. */
    const formationBlock = (side, team) => {
      const note = h('p', { class: 'text-xs text-muted' });
      const suggest = () => {
        const result = team.suggestLineup(formations[side]);
        if (!result) {
          note.textContent = 'Choose 5-1, 4-2 or 6-2 to get a suggested lineup.';
          return;
        }
        chosen[side].splice(0, 6, ...result.lineup);
        redraw[side]();
        const roles = LINEUP_PATTERNS[formations[side]].map((role, i) => `${i + 1} ${role}`).join(' · ');
        note.textContent = [`Suggested for ${FORMATIONS[formations[side]]} from your players' positions (${roles}).`, ...result.notes].join(' ');
      };
      return h(
        'div',
        { class: 'flex col gap-1' },
        h('span', { class: 'text-sm text-muted' }, 'Formation'),
        formationChoices(formations[side], (key) => {
          formations[side] = key;
          if (key !== 'none') suggest();
          else note.textContent = '';
        }),
        h('button', { class: 'btn btn-sm', type: 'button', onClick: suggest }, 'Suggest lineup'),
        note,
      );
    };

    const sideForm = (side) => {
      const team = match.team(side);
      chosen[side] = [...initialFor(side)];
      const lineup = chosen[side];
      let picked = null; // the position (index) waiting for a player
      // The next empty position after `from`, in position order 1 to 6 (null when the pie is full): it is selected for you.
      const nextEmpty = (from) => [...lineup.keys()].find((i) => i > from && !lineup[i]) ?? null;
      const court = h('div', { class: 'flex col', 'aria-label': `${team.name} lineup` });
      const bench = h('div', { class: 'grid cols-4 gap-2', 'aria-label': `${team.name} bench` });
      const hint = h('p', { class: 'text-xs text-muted' });
      const captainBox = h('div', { class: 'flex col gap-1', 'aria-label': `${team.name} captain on court` });
      // 5 player rule: the team starts the set with five players and the ghost in position 6
      const fiveBox = h('div', { class: 'flex col gap-1', 'aria-label': `${team.name} five players` });
      const hasGhost = () => lineup.includes(GHOST_ID);
      const drawFive = () => {
        if (!match.config.fivePlayerRule) return;
        const forced = state.out[side].size > 0; // someone has left the match: five it is
        fiveBox.replaceChildren(
          h(
            'label',
            { class: 'flex items-center gap-2 text-sm' },
            h('input', {
              type: 'checkbox',
              'aria-label': `${team.name} plays with five players`,
              checked: hasGhost(),
              disabled: forced,
              onChange: (e) => {
                if (e.target.checked) lineup[5] = GHOST_ID;
                else lineup[5] = null; // position 6 is empty again: place a player there
                picked = nextEmpty(-1);
                draw();
              },
            }),
            h('span', {}, hasGhost() ? 'Five players: the ghost takes position 6 (it rotates; when it reaches position 1 the serve is lost, no point)' : 'Play with five players (5 player rule)'),
          ),
        );
      };
      // A team must always have a captain on court: its captain in the lineup, or another player appointed.
      const drawCaptain = () => {
        if (captainIn(side)) {
          gameCaptain[side] = null;
          captainBox.replaceChildren(h('p', { class: 'text-xs bold' }, `Captain on court: #${team.player(team.captainId).number}`));
        } else {
          if (!gameCaptain[side] || !lineup.includes(gameCaptain[side])) gameCaptain[side] = null;
          captainBox.replaceChildren(
            h('p', { class: 'text-xs bold' }, team.captainId ? `The captain (#${team.player(team.captainId).number}) is not in the lineup: appoint the captain on court.` : 'Appoint the captain on court.'),
            h(
              'div',
              { class: 'flex wrap gap-2' },
              lineup
                .filter((id) => id && team.player(id).position !== 'L' && id !== GHOST_ID)
                .map((id) =>
                  h(
                    'button',
                    {
                      type: 'button',
                      class: cx('btn btn-sm', gameCaptain[side] === id && 'btn-primary'),
                      'aria-pressed': gameCaptain[side] === id ? 'true' : 'false',
                      'aria-label': `Captain on court ${team.player(id).label}`,
                      onClick: () => {
                        gameCaptain[side] = id;
                        draw();
                      },
                    },
                    `#${team.player(id).number}`,
                  ),
                ),
            ),
          );
        }
        updateConfirm();
      };

      const draw = () => {
        const captainId = captainIn(side) ? team.captainId : gameCaptain[side];
        court.replaceChildren(
          pie(
            COURT_LAYOUT.map((position) => {
              const index = position - 1;
              const player = team.player(lineup[index]);
              if (!player) {
                const selected = picked === index;
                return {
                  position,
                  interactive: true,
                  className: cx('is-empty', selected && 'is-selected'),
                  attrs: { 'aria-pressed': selected ? 'true' : 'false', 'aria-label': `${team.name} position ${position}: empty` },
                  onClick: () => {
                    if (picked === null) picked = index;
                    else if (picked === index) picked = null;
                    else {
                      [lineup[picked], lineup[index]] = [lineup[index], lineup[picked]]; // move a player into the empty position
                      picked = null;
                    }
                    draw();
                  },
                  number: h('span', { class: 'text-xl bold text-muted' }, '+'),
                  sub: [h('span', { class: 'text-xs text-muted' }, 'empty')],
                };
              }
              const isCaptain = captainId === player.id;
              const selected = picked === index;
              const isServer = position === 1 && side === firstServer;
              if (player.isGhost) {
                return { position, interactive: false, className: cx('is-ghost'), attrs: { 'aria-label': `${team.name} position ${position}: ghost` }, number: h('span', { class: 'text-lg bold' }, 'Ghost'), sub: [h('span', { class: 'text-xs text-muted' }, 'no player')], extras: [] };
              }
              return {
                position,
                interactive: true,
                className: cx(selected && 'is-selected', isServer && 'is-server'),
                attrs: { 'aria-pressed': selected ? 'true' : 'false', 'aria-label': `${team.name} position ${position}: ${player.label}` },
                onClick: () => {
                  if (picked === null) picked = index;
                  else if (picked === index) picked = null;
                  else {
                    [lineup[picked], lineup[index]] = [lineup[index], lineup[picked]];
                    picked = null;
                  }
                  draw();
                },
                number: h('span', { class: cx('text-xl', 'bold', 'tabular', isCaptain && 'num-captain') }, String(player.number)),
                sub: [
                  player.name ? h('span', { class: 'text-xs text-muted truncate w-full slot-name' }, player.name) : null,
                  team.marks(player) ? h('span', { class: 'text-xs text-side bold' }, team.marks(player)) : null,
                ],
              };
            }),
          ),
        );
        const inLineup = new Set(lineup);
        const available = team.players.filter((p) => p.position !== 'L' && !inLineup.has(p.id) && !state.out[side].has(p.id)); // a libero never starts a set; someone who left the match cannot play
        bench.replaceChildren(
          ...available.map((p) =>
            h(
              'button',
              {
                type: 'button',
                class: 'btn flex col',
                'aria-label': `Bench ${p.label}`,
                onClick: () => {
                  if (picked === null) {
                    hint.textContent = 'Tap a position on the court first, then the player to put there.';
                    return;
                  }
                  lineup[picked] = p.id;
                  picked = nextEmpty(picked); // on to the next empty position
                  draw();
                },
              },
              h('span', { class: 'text-lg bold' }, String(p.number)),
              p.name ? h('span', { class: 'text-xs truncate w-full' }, p.name) : null,
              team.marks(p) ? h('span', { class: 'text-xs text-side bold' }, team.marks(p)) : null,
            ),
          ),
        );
        bench.hidden = !available.length;
        hint.textContent = picked !== null ? `Position ${picked + 1}: tap the bench player who starts there (or tap another position to move a player).` : lineup.every((id) => !id) ? 'The pie is empty: tap a position, then the bench player who starts there.' : 'Tap a position, then a bench player to put there, or another position to swap.';
        drawFive();
        drawCaptain();
      };
      // Empty the pie to start over. Someone who left the match forces the ghost, which stays.
      const clear = () => {
        lineup.fill(null);
        if (state.out[side].size) lineup[5] = GHOST_ID;
        picked = nextEmpty(-1); // start again from the first empty position
        gameCaptain[side] = null;
        draw();
      };
      redraw[side] = draw;
      picked = nextEmpty(-1); // an empty pie starts with position 1 selected
      draw();

      return h(
        'fieldset',
        { class: `side-${side} border rounded p-3 flex col gap-3` },
        h('legend', { class: 'text-sm bold text-side px-2' }, team.name),
        withFormation ? formationBlock(side, team) : null,
        fiveBox,
        court,
        h('button', { class: 'btn btn-sm self-center', type: 'button', onClick: clear }, 'Clear lineup'),
        captainBox,
        h('span', { class: 'text-xs text-muted upper bold' }, 'Bench'),
        bench,
        hint,
      );
    };

    const sidesText = state.leftSide ? `${match.team(state.leftSide).name} start on the left.` : '';

    return Modal.open(`Lineup · set ${state.nextSetNumber}`, (close) => {
      const form = h(
        'form',
        {
          class: 'flex col gap-3',
          onSubmit: (event) => {
            event.preventDefault();
            if (sides.some(incomplete)) return; // every position needs a player
            const lineups = Object.fromEntries(SIDES.map((side) => [side, sides.includes(side) ? [...chosen[side]] : startingFor(side)]));
            // Formations first, so the log reads in order; only the ones that changed.
            for (const side of withFormation ? sides : []) {
              if (formations[side] !== state.formation[side] && !controller.setFormation(side, formations[side])) return;
            }
            const gameCaptains = Object.fromEntries(sides.map((side) => [side, captainIn(side) ? null : gameCaptain[side]]));
            if (controller.lineup(lineups, gameCaptains)) close();
          },
        },
        firstServer
          ? h('p', { class: 'text-sm bold' }, `${match.team(firstServer).name} serve first. ${sidesText}`)
          : null,
        h('p', { class: 'text-xs text-muted' }, 'Each team is a pie of six slices seen from above, the net at the top: front row 4-3-2 above, back row 5-6-1 below. Position 1 is the server; the order runs 1 to 6 in rotation.'),
        ...sides.map(sideForm),
        (confirmButton = h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, 'Confirm lineup')),
      );
      updateConfirm();
      return form;
    });
  }
}

/**
 * End the set before it is won on the court: a team forfeits, the venue is not safe, or another reason.
 * The set is awarded to a team (the score stays as played) and the match can be ended with it.
 */
export class EndSetEarlyDialog {
  static open(controller) {
    const { match, state } = controller;
    const set = state.current;
    if (!set || !state.isLive) return null;
    const name = (side) => match.team(side).name;
    const { home, away } = set.score;
    const form = {
      reason: 'forfeit',
      note: '',
      forfeiting: null, // the team that forfeits (reason: forfeit); the set goes to the other one
      awarded: home === away ? null : home > away ? 'home' : 'away', // otherwise: the team the set goes to
      endMatch: false,
      matchWinner: null,
    };
    const awardedTo = () => (form.reason === 'forfeit' ? (form.forfeiting ? otherSide(form.forfeiting) : null) : form.awarded);
    const tallyAfter = () => {
      const side = awardedTo();
      const tally = { ...state.setsWon };
      if (side) tally[side] += 1;
      return tally;
    };
    const chips = (label, options, current, pick, aria) =>
      h(
        'div',
        { class: 'flex col gap-1', 'aria-label': aria },
        h('span', { class: 'text-sm bold' }, label),
        h(
          'div',
          { class: 'flex wrap gap-2' },
          options.map(([value, text]) =>
            h('button', { type: 'button', class: cx('btn btn-sm card-chip', current === value && 'btn-primary'), 'aria-pressed': current === value ? 'true' : 'false', onClick: () => pick(value) }, text),
          ),
        ),
      );
    const body = h('div', { class: 'flex col gap-3' });
    const submit = h('button', { class: 'btn btn-danger btn-lg', type: 'submit' }, 'End set');

    // the button is ready once what the set needs is filled in (typing in the note does not redraw the form)
    const sync = () => {
      const side = awardedTo();
      const tally = tallyAfter();
      const outright = side && match.config.setsToWin !== null && tally[side] >= match.config.setsToWin;
      const needsMatchWinner = form.endMatch && !outright && tally.home === tally.away;
      submit.disabled = !side || (form.reason === 'other' && !form.note.trim()) || (needsMatchWinner && !form.matchWinner);
      submit.textContent = form.endMatch || outright ? 'End set and match' : 'End set';
    };

    const draw = () => {
      const side = awardedTo();
      const tally = tallyAfter();
      const outright = side && match.config.setsToWin !== null && tally[side] >= match.config.setsToWin;
      const level = tally.home === tally.away;
      const needsMatchWinner = form.endMatch && !outright && level;
      const sides = SIDES.map((s) => [s, name(s)]);
      body.replaceChildren(
        h('p', { class: 'text-sm text-muted' }, `Set ${set.number} is stopped at ${home}–${away}. The score stays as played and the set is awarded to a team.`),
        chips('Why?', Object.entries(EARLY_REASONS), form.reason, (value) => ((form.reason = value), draw()), 'Reason'),
        form.reason === 'forfeit'
          ? chips('Which team forfeits?', sides, form.forfeiting, (value) => ((form.forfeiting = value), draw()), 'Forfeiting team')
          : chips('Set awarded to', sides, form.awarded, (value) => ((form.awarded = value), draw()), 'Set awarded to'),
        h(
          'label',
          { class: 'flex col gap-1 text-sm' },
          form.reason === 'other' ? 'What happened? (required)' : 'Note (optional)',
          h('input', { class: 'input', type: 'text', 'aria-label': 'Note', value: form.note, onInput: (e) => {
              form.note = e.target.value;
              sync();
            },
          }),
        ),
        side ? h('p', { class: 'text-sm bold' }, `${name(side)} win the set. Sets: ${tally.home}–${tally.away}.`) : null,
        outright
          ? h('p', { class: 'text-sm bold' }, `That gives ${name(side)} the match.`)
          : h(
              'label',
              { class: 'flex items-center gap-2 text-sm' },
              h('input', { type: 'checkbox', 'aria-label': 'End the match too', checked: form.endMatch, onChange: (e) => ((form.endMatch = e.target.checked), draw()) }),
              'End the match too (no more sets)',
            ),
        needsMatchWinner ? chips('Match awarded to', sides, form.matchWinner, (value) => ((form.matchWinner = value), draw()), 'Match awarded to') : null,
        form.endMatch && !outright && !level ? h('p', { class: 'text-sm' }, `${name(tally.home > tally.away ? 'home' : 'away')} win the match on sets.`) : null,
      );
      sync();
    };
    draw();

    return Modal.open(`End set ${set.number} early`, (close) =>
      h(
        'form',
        {
          class: 'flex col gap-3',
          onSubmit: (event) => {
            event.preventDefault();
            const outright = tallyAfter()[awardedTo()] >= (match.config.setsToWin ?? Infinity);
            const ok = controller.endSetEarly({
              reason: form.reason,
              note: form.note,
              awardedTo: awardedTo(),
              endMatch: form.endMatch && !outright,
              ...(form.matchWinner ? { matchWinner: form.matchWinner } : {}),
            });
            if (ok) close();
          },
        },
        body,
        submit,
      ),
    );
  }
}

export class RemovePointsDialog {
  /** Takes points off one team's score without undoing what happened since (e.g. a rotation fault awarded later). */
  static open(controller) {
    const { match, state } = controller;
    const set = state.current;
    if (!set || !state.isLive) return null;
    const name = (side) => match.team(side).name;
    const form = { side: null, count: 1, reason: 'rotation', note: '' };
    const body = h('div', { class: 'flex col gap-3' });
    const submit = h('button', { class: 'btn btn-danger btn-lg', type: 'submit' }, 'Remove points');
    const sync = () => {
      const max = form.side ? set.score[form.side] : 0;
      submit.disabled = !form.side || form.count < 1 || form.count > max || (form.reason === 'other' && !form.note.trim());
      submit.textContent = form.side ? `Remove ${form.count} from ${name(form.side)}` : 'Remove points';
    };
    const chips = (label, options, current, pick, aria) =>
      h(
        'div',
        { class: 'flex col gap-1', 'aria-label': aria },
        h('span', { class: 'text-sm bold' }, label),
        h('div', { class: 'flex wrap gap-2' }, options.map(([value, text]) =>
          h('button', { type: 'button', class: cx('btn btn-sm', current === value && 'btn-primary'), 'aria-pressed': current === value ? 'true' : 'false', onClick: () => pick(value) }, text),
        )),
      );
    const draw = () => {
      const max = form.side ? set.score[form.side] : 0;
      form.count = Math.min(Math.max(form.count, 1), Math.max(max, 1));
      body.replaceChildren(
        h('p', { class: 'text-sm text-muted' }, `Set ${set.number} is ${set.score.home}–${set.score.away}. Only the chosen team loses points; the other team keeps theirs, and the rotation and serve stay as they are.`),
        chips('Which team loses points?', SIDES.map((s) => [s, `${name(s)} (${set.score[s]})`]), form.side, (value) => ((form.side = value), draw()), 'Team'),
        h(
          'div',
          { class: 'flex items-center justify-center gap-3', 'aria-label': 'Points to remove' },
          h('button', { type: 'button', class: 'btn', 'aria-label': 'Fewer points', disabled: form.count <= 1, onClick: () => ((form.count -= 1), draw()) }, '−'),
          h('span', { class: 'text-xl bold tabular' }, String(form.count)),
          h('button', { type: 'button', class: 'btn', 'aria-label': 'More points', disabled: !form.side || form.count >= max, onClick: () => ((form.count += 1), draw()) }, '+'),
        ),
        chips('Why?', [['rotation', 'Rotation fault'], ['other', 'Other']], form.reason, (value) => ((form.reason = value), draw()), 'Reason'),
        h(
          'label',
          { class: 'flex col gap-1 text-sm' },
          form.reason === 'other' ? 'What happened? (required)' : 'Note (optional)',
          h('input', { class: 'input', type: 'text', 'aria-label': 'Note', value: form.note, onInput: (e) => ((form.note = e.target.value), sync()) }),
        ),
      );
      sync();
    };
    draw();
    return Modal.open('Remove points', (close) =>
      h('form', { class: 'flex col gap-3', onSubmit: (event) => {
          event.preventDefault();
          const ok = controller.removePoints({ side: form.side, count: form.count, reason: form.reason, note: form.note.trim() });
          if (ok) close();
        } }, body, submit),
    );
  }
}

/** 5 player rule: a player leaves for good, the team plays on with five and the ghost takes position 6. */
export class FivePlayersDialog {
  static open(controller) {
    const { match, state } = controller;
    const set = state.current;
    if (!set || !state.isLive || !match.config.fivePlayerRule) return null;
    const candidates = SIDES.filter((side) => !set.lineups[side].includes(GHOST_ID));
    if (!candidates.length) {
      Toast.show('Both teams already play with five players.');
      return null;
    }
    const form = { side: candidates[0], outId: null, reason: '', gameCaptain: null };
    const body = h('div', { class: 'flex col gap-3' });
    const submit = h('button', { class: 'btn btn-danger btn-lg', type: 'submit' }, 'Continue with five players');
    const draw = () => {
      const team = match.team(form.side);
      const lineup = set.lineups[form.side];
      const after = form.outId ? withGhost(lineup, form.outId) : null;
      const captainLeaves = form.outId && state.captainOnCourt(form.side) === form.outId;
      if (!captainLeaves) form.gameCaptain = null;
      else if (!after.includes(form.gameCaptain)) form.gameCaptain = null;
      const show = (ids, interactive) =>
        pie(
          COURT_LAYOUT.map((position) => {
            const player = team.player(ids[position - 1]);
            if (player.isGhost) return { position, interactive: false, className: cx('is-ghost'), number: h('span', { class: 'text-lg bold' }, 'Ghost'), sub: [], extras: [] };
            const picked = interactive && form.outId === player.id;
            return {
              position,
              interactive,
              className: cx(picked && 'is-selected'),
              attrs: interactive ? { 'aria-pressed': picked ? 'true' : 'false', 'aria-label': `Leaves: ${player.label}, position ${position}` } : {},
              onClick: () => ((form.outId = player.id), draw()),
              number: h('span', { class: 'text-xl bold tabular' }, String(player.number)),
              sub: [player.name ? h('span', { class: 'text-xs text-muted truncate w-full slot-name' }, player.name) : null],
              extras: [],
            };
          }),
        );
      body.replaceChildren(
        h('p', { class: 'text-sm text-muted' }, 'The player who leaves cannot return to the match. The ghost takes position 6 and the players shuffle one position clockwise (the way the team rotates) to make room. The ghost rotates; when it reaches position 1 the team loses the serve and no point is awarded.'),
        candidates.length > 1
          ? h('div', { class: 'flex gap-2', 'aria-label': 'Team' }, candidates.map((side) => h('button', { type: 'button', class: cx('btn btn-sm grow', form.side === side && 'btn-primary'), 'aria-pressed': form.side === side ? 'true' : 'false', onClick: () => ((form.side = side), (form.outId = null), draw()) }, match.team(side).name)))
          : h('p', { class: 'text-sm bold' }, match.team(form.side).name),
        h('p', { class: 'text-sm bold' }, 'Tap the player who leaves'),
        h('div', { class: `side-${form.side}` }, show(lineup, true)),
        after ? h('div', { class: `side-${form.side} flex col gap-1`, 'aria-label': 'After the change' }, h('p', { class: 'text-sm bold' }, 'After the change'), show(after, false)) : null,
        captainLeaves
          ? h(
              'div',
              { class: 'flex col gap-1', 'aria-label': 'Appoint the captain on court' },
              h('p', { class: 'text-sm bold' }, 'The captain on court leaves: who is the captain now?'),
              h('div', { class: 'flex wrap gap-2' }, after.filter((id) => id !== GHOST_ID && team.player(id).position !== 'L').map((id) => h('button', { type: 'button', class: cx('btn btn-sm', form.gameCaptain === id && 'btn-primary'), 'aria-pressed': form.gameCaptain === id ? 'true' : 'false', 'aria-label': `Captain ${team.player(id).label}`, onClick: () => ((form.gameCaptain = id), draw()) }, `#${team.player(id).number}`))),
            )
          : null,
        h('label', { class: 'flex col gap-1 text-sm' }, 'Reason (optional)', h('input', { class: 'input', type: 'text', 'aria-label': 'Reason', placeholder: 'Injury', value: form.reason, onInput: (e) => (form.reason = e.target.value) })),
      );
      submit.disabled = !form.outId || (captainLeaves && !form.gameCaptain);
    };
    draw();
    return Modal.open('Player leaves: five players', (close) =>
      h('form', { class: 'flex col gap-3', onSubmit: (event) => {
          event.preventDefault();
          const ok = controller.fivePlayers({ side: form.side, outId: form.outId, reason: form.reason.trim(), ...(form.gameCaptain ? { gameCaptain: form.gameCaptain } : {}) });
          if (ok) close();
        } }, body, submit),
    );
  }
}

/** After a signature is saved: the scoresheet column it went into, with that box pointed out. */
export class SignedDialog {
  static open(match, { highlight, where }) {
    const tournament = null;
    const close = Modal.open('Signature saved', (close) =>
      h(
        'div',
        { class: 'flex col gap-3' },
        h('p', { class: 'text-sm' }, `Saved on the scoresheet: ${where}.`),
        new ScoreSheet(match, tournament, { only: 'side', highlight }).render(),
        h('button', { class: 'btn btn-primary', type: 'button', onClick: close }, 'Done'),
      ),
    );
    // the box the signature went into may be below the fold of the popup
    setTimeout(() => document.querySelector('.modal .sheet-highlight')?.scrollIntoView({ block: 'center' }), 0);
    return close;
  }
}

/**
 * The remarks of the match (or of one set) as a list, and, with a `controller`, a box to add another.
 * Shared by the Remarks button and the recaps, so a remark written in one place shows in the others.
 */
export function remarksBlock(match, { controller = null, setNumber = null } = {}) {
  const row = (entry) =>
    h(
      'div',
      { class: 'flex items-start gap-3 py-1 border-b text-sm' },
      h('span', { class: 'text-xs text-muted shrink-0 tabular' }, [entry.set ? `S${entry.set}` : '', clockTime(entry.t)].filter(Boolean).join(' · ')),
      h('span', { class: 'grow' }, entry.text),
    );
  const list = h('div', { class: 'flex col', 'aria-label': 'Remarks' });
  const empty = h('p', { class: 'text-sm text-muted' }, 'No remarks yet.');
  const paint = () => {
    const entries = match.state.remarks(setNumber);
    list.replaceChildren(...entries.map(row));
    empty.hidden = entries.length > 0;
  };
  paint();
  const parts = [h('h3', { class: 'text-sm upper text-muted bold' }, 'Remarks'), list, empty];
  if (controller) {
    const input = h('textarea', { class: 'textarea', rows: 3, maxlength: 500, placeholder: 'e.g. Delay in set 2, ball changed, protest lodged', 'aria-label': 'New remark' });
    parts.push(
      input,
      h(
        'button',
        {
          class: 'btn',
          type: 'button',
          onClick: () => {
            if (!input.value.trim() || !controller.remark(input.value)) return;
            input.value = '';
            paint();
          },
        },
        'Add remark',
      ),
    );
  }
  return h('div', { class: 'flex col gap-2', 'aria-label': 'Remarks block' }, ...parts);
}

/** The Remarks button of the scorer and the coach: write a remark about the match. */
export class RemarkDialog {
  static open(controller) {
    return Modal.open('Remarks', (close) => {
      const box = h('div', { class: 'flex col gap-3' });
      const draw = () => box.replaceChildren(sanctionForm(controller, draw), remarksBlock(controller.match, { controller }), h('button', { class: 'btn btn-primary', type: 'button', onClick: close }, 'Done'));
      draw();
      return box;
    });
  }
}

/**
 * Default remarks for the official cards (warning, penalty, expulsion, disqualification): pick the card, the team, a player or the coach, and
 * the reason. The time, the set and the score are added by themselves.
 */
function sanctionForm(controller, onDone) {
  const { match } = controller;
  const form = { kind: null, side: null, playerId: '' };
  const holder = h('div', { class: 'flex col gap-2', 'aria-label': 'Sanction' });
  const reason = h('input', { class: 'input', type: 'text', maxlength: 300, placeholder: 'Reason', 'aria-label': 'Sanction reason' });
  const submit = h('button', { class: 'btn btn-danger', type: 'button', disabled: true }, 'Record card');
  const chips = (label, options, current, pick, aria) =>
    h(
      'div',
      { class: 'flex col gap-1', 'aria-label': aria },
      h('span', { class: 'text-sm bold' }, label),
      h('div', { class: 'flex wrap gap-2' }, options.map(([value, text]) =>
        h('button', { type: 'button', class: cx('btn btn-sm', current === value && 'btn-primary'), 'aria-pressed': current === value ? 'true' : 'false', onClick: () => pick(value) }, text),
      )),
    );
  const sync = () => {
    submit.disabled = !(form.kind && form.side && reason.value.trim());
    submit.replaceChildren(...(form.kind ? [cardIcon(form.kind), h('span', {}, `Record ${SANCTIONS[form.kind].toLowerCase()}`)] : [h('span', {}, 'Record card')]));
  };
  const draw = () => {
    const team = form.side ? match.team(form.side) : null;
    holder.replaceChildren(
      ...[
      chips('Card', Object.entries(SANCTIONS).map(([key, label]) => [key, [cardIcon(key), h('span', {}, `${label} · ${SANCTION_RULES[key].term}`)]]), form.kind, (v) => ((form.kind = v), draw()), 'Card'),
      form.kind
        ? h('p', { class: 'text-xs text-muted', 'aria-label': 'What the card means' }, `${SANCTION_RULES[form.kind].term}: ${SANCTION_RULES[form.kind].sanction ? 'a sanction' : 'not a sanction'}. ${SANCTION_RULES[form.kind].effect[0].toUpperCase()}${SANCTION_RULES[form.kind].effect.slice(1)}. Only noted here: the score, the serve and the lineup are not changed.`)
        : null,
      chips('Team', SIDES.map((side) => [side, match.team(side).name]), form.side, (v) => ((form.side = v), (form.playerId = ''), draw()), 'Sanction team'),
      team
        ? h(
            'select',
            { class: 'select', 'aria-label': 'Sanctioned person', onChange: (e) => (form.playerId = e.target.value) },
            h('option', { value: '' }, 'The coach'),
            team.players.map((p) => h('option', { value: p.id, selected: p.id === form.playerId }, `Player ${p.label}`)),
          )
        : null,
      reason,
      submit,
      ].filter(Boolean),
    );
    sync();
  };
  reason.addEventListener('input', sync);
  submit.addEventListener('click', () => {
    if (!controller.sanction({ kind: form.kind, side: form.side, playerId: form.playerId || null, reason: reason.value })) return;
    onDone();
  });
  draw();
  return h('div', { class: 'flex col gap-2 pb-1 border-b' }, h('h3', { class: 'text-sm upper text-muted bold' }, 'Yellow / red card'), holder);
}

/**
 * The scorer's popup when a team asks for a timeout: who asked and how many timeouts that team has left after this
 * one. The timeout is recorded (and the countdown starts) only when the scorer confirms it.
 */
export class TimeoutRequestDialog {
  static open(controller, side, onConfirmed) {
    const { match, state } = controller;
    const set = state.current;
    if (!set || !state.isLive) return null;
    const limit = match.config.timeoutsPerSet;
    const used = set.timeouts[side];
    const left = limit === null ? null : limit - used - 1; // after this request
    return Modal.open('Timeout requested', (close) =>
      h(
        'div',
        { class: `side-${side} flex col items-center gap-3 text-center`, 'aria-label': 'Timeout request' },
        h('span', { class: 'text-xs upper text-muted' }, 'Timeout requested by'),
        h('span', { class: 'text-xl bold text-side' }, match.team(side).name),
        h('span', { class: 'text-xs upper text-muted' }, 'Timeouts left after this one'),
        h('span', { class: 'text-xl bold tabular', 'aria-label': left === null ? 'Unlimited timeouts left' : `${left} of ${limit} timeouts left` }, left === null ? 'Unlimited' : `${left} of ${limit}`),
        h(
          'button',
          {
            class: 'btn btn-primary btn-lg w-full',
            type: 'button',
            onClick: () => {
              if (!controller.timeout(side)) return;
              close();
              onConfirmed?.(side);
            },
          },
          'Confirm timeout',
        ),
        h('button', { class: 'btn w-full', type: 'button', onClick: close }, 'Cancel'),
      ),
    );
  }
}

export class SetRecapDialog {
  /** With the scorer's `controller`, a set that is decided but not recorded is confirmed here. */
  static open(match, number, { controller = null } = {}) {
    const recap = match.state.setRecap(number);
    if (!recap) return null;
    const { decided } = match.state;
    const confirming = Boolean(controller && decided?.kind === 'set' && decided.set === number);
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
        remarksBlock(match, { controller, setNumber: number }),
        confirming
          ? h(
              'div',
              { class: 'flex col gap-2' },
              h('p', { class: 'text-xs text-muted text-center' }, 'The set is recorded when you confirm. Until then you can still undo the last point.'),
              h('button', { class: 'btn btn-primary btn-lg w-full', type: 'button', onClick: () => controller.confirmEnd() && close() }, 'Confirm end of set'),
              h('button', { class: 'btn w-full', type: 'button', onClick: close }, 'Not yet'),
            )
          : h('button', { class: 'btn btn-primary w-full', onClick: close }, 'Continue'),
      ),
    );
  }
}

/**
 * The scorer's end-of-match recap: (when the last point has decided the match, the scorer confirms it
 * here and only then does the match end) who won, the score of every set, the totals, how long it took
 * and the remarks kept on the match. Remarks can still be added here; each one goes into the record.
 */
export class MatchRecapDialog {
  static open(controller) {
    const { match } = controller;
    if (match.state.status !== 'finished' && match.state.status !== 'awaiting_end') return null;
    const body = h('div', { class: 'flex col gap-3', 'aria-label': 'Match recap' });
    let close = () => {};
    const draw = () => body.replaceChildren(...MatchRecapDialog.#content(controller, () => close(), draw));
    draw();
    close = Modal.open('Match recap', body);
    return close;
  }

  static #content(controller, close, draw) {
    const { match } = controller;
    const { state } = match;
    const awaiting = state.status === 'awaiting_end';
    const winnerSide = awaiting ? state.decided.side : state.winner;
    const name = (side) => match.team(side).name;
    const loser = otherSide(winnerSide);
    const total = state.totalPoints();
    const minutes = state.clock.startedAt != null && (state.clock.endedAt != null || awaiting) ? Math.max(1, Math.round(state.elapsedMs() / 60000)) : null;
    return [
      h(
        'div',
        { class: `side-${winnerSide} flex col items-center gap-1 text-center` },
        h('span', { class: 'text-xs upper text-muted' }, awaiting ? 'The last point decided the match' : 'Match won by'),
        h('span', { class: 'text-xl bold text-side' }, name(winnerSide)),
        h('span', { class: 'text-xl bold tabular' }, `${state.setsWon[winnerSide]}–${state.setsWon[loser]}`),
        h('span', { class: 'text-sm text-muted' }, [`${total.home}–${total.away} in points`, minutes != null ? `${minutes} min` : null].filter(Boolean).join(' · ')),
      ),
      h(
        'table',
        { class: 'table text-sm tabular', 'aria-label': 'Match set scores' },
        h('thead', {}, h('tr', {}, ...['Set', name('home'), name('away')].map((label) => h('th', {}, label)))),
        h(
          'tbody',
          {},
          state.sets.map((set) =>
            h(
              'tr',
              {},
              h('td', {}, String(set.number)),
              h('td', { class: set.winner === 'home' ? 'bold' : '' }, String(set.score.home)),
              h('td', { class: set.winner === 'away' ? 'bold' : '' }, String(set.score.away)),
            ),
          ),
          h('tr', { class: 'is-leader' }, h('td', {}, 'Total'), h('td', {}, String(total.home)), h('td', {}, String(total.away))),
        ),
      ),
      remarksBlock(match, { controller }),
      // the official report: once the match is confirmed, the captains, the referees and the scorer sign it here
      awaiting || match.role !== 'scorer' ? null : MatchRecapDialog.#signatures(controller, draw),
      awaiting
        ? h(
            'div',
            { class: 'flex col gap-2' },
            h('p', { class: 'text-xs text-muted text-center' }, 'The match ends when you confirm. Until then you can still undo the last point. The scoresheet is signed after that.'),
            h('button', { class: 'btn btn-primary btn-lg w-full', type: 'button', onClick: () => controller.confirmEnd() && draw() }, 'Confirm end of match'),
            h('button', { class: 'btn w-full', type: 'button', onClick: close }, 'Not yet'),
          )
        : h('button', { class: 'btn btn-primary w-full', type: 'button', onClick: close }, 'Done'),
    ];
  }

  /** The signatures still missing after the match: each is saved on the scoresheet, which pops up to show where. */
  static #signatures(controller, draw) {
    const { match } = controller;
    const name = (side) => match.team(side).name;
    const slots = [
      ['captainHome', `${name('home')}: captain`, `the "Captain" box of the ${name('home')} side`],
      ['captainAway', `${name('away')}: captain`, `the "Captain" box of the ${name('away')} side`],
      ['referee1', '1st Referee', 'the "1st Referee" box'],
      ['referee2', '2nd Referee', 'the "2nd Referee" box'],
      ['scorer', 'Scorer', 'the "Scorer" box'],
    ];
    const missing = slots.filter(([key]) => !match.state.matchSignatures[key]);
    const signed = slots.length - missing.length;
    return h(
      'div',
      { class: 'flex col gap-3', 'aria-label': 'Signatures after match' },
      h('h3', { class: 'text-sm upper text-muted bold' }, `Signatures after match (${signed}/${slots.length})`),
      missing.length ? null : h('p', { class: 'text-sm' }, 'Everyone has signed. The signatures are on the scoresheet.'),
      missing.map(([key, label, where]) =>
        h(
          'div',
          { class: 'flex col gap-2', 'aria-label': label },
          h('span', { class: 'text-sm bold' }, label),
          new SignaturePad({
            label,
            onSave: (png) => {
              if (!controller.signMatch(key, png)) return;
              draw();
              SignedDialog.open(match, { highlight: `match-${key}`, where: `${where} of "Signatures after match"` });
            },
          }).render(),
        ),
      ),
    );
  }
}

/**
 * A read-only look at one finished phase of the match (tapped in the breadcrumbs): the toss,
 * a lineup, the first whistle, a whole set or the end. Nothing here can be changed.
 * `sides` are the teams shown (the coach sees only their own lineup).
 */
export class PhaseReviewDialog {
  /** `onChange`: given when this step can still be changed (before the set starts): a Change button opens its editor. */
  static open(match, item, { sides = SIDES, onChange = null, names = true } = {}) {
    const { state } = match;
    const name = (side) => match.team(side).name;
    const set = state.sets.find((x) => x.number === item.set);
    const line = (label, value) =>
      h(
        'div',
        { class: 'flex items-center justify-between gap-3 py-1 border-b' },
        h('span', { class: 'text-sm text-muted' }, label),
        h('span', { class: 'text-sm bold text-right' }, value),
      );
    const body = () => {
      switch (item.kind) {
        case 'toss': {
          const toss = state.tosses.find((t) => t.set === item.set);
          const entry = state.log.find((e) => e.type === 'toss' && e.text.startsWith(`Toss: ${name(toss?.winner ?? 'home')}`));
          if (!toss) return [h('p', { class: 'text-sm text-muted' }, 'No toss was recorded.')];
          return [
            line('Won the toss', name(toss.winner)),
            line('First serve', name(toss.serving)),
            line('Start on the left', name(toss.left)),
            entry?.t ? line('Time', clockTime(entry.t)) : null,
          ];
        }
        case 'lineup': {
          const lineups = set?.startLineups;
          if (!lineups) return [h('p', { class: 'text-sm text-muted' }, 'No lineup was recorded.')];
          return sides.map((side) => {
            const team = match.team(side);
            return h(
              'section',
              { class: `side-${side} flex col`, 'aria-label': `${team.name} lineup` },
              h('h3', { class: 'text-sm bold text-side py-1' }, team.name),
              lineups[side].map((id, i) =>
                line(`Position ${i + 1}`, [names ? team.player(id)?.label : team.player(id) && `#${team.player(id).number}`, team.player(id)?.position && `(${team.player(id).position})`].filter(Boolean).join(' ')),
              ),
            );
          });
        }
        case 'whistle':
          if (!set) return [h('p', { class: 'text-sm text-muted' }, 'The set has not started.')];
          return [
            line('First whistle', clockTime(set.startedAt) || '–'),
            line('Serving', name(set.firstServer)),
            line('Start on the left', name(set.left)),
          ];
        case 'set': {
          const recap = state.setRecap(item.set);
          if (!recap) return [h('p', { class: 'text-sm text-muted' }, 'This set has not been played.')];
          const minutes = recap.durationMs == null ? '–' : `${Math.max(1, Math.round(recap.durationMs / 60000))} min`;
          return [
            line('Score', `${name('home')} ${recap.score.home}–${recap.score.away} ${name('away')}`),
            recap.winner ? line('Won by', name(recap.winner)) : line('Status', 'Not finished'),
            line('Time', `${clockTime(recap.startedAt)} – ${clockTime(recap.endedAt) || '…'} · ${minutes}`),
            line('Longest run', `${recap.longestRun.home} / ${recap.longestRun.away}`),
            line('Timeouts', `${recap.timeouts.home} / ${recap.timeouts.away}`),
            line('Substitutions', `${recap.subs.home} / ${recap.subs.away}`),
          ];
        }
        default:
          return [
            line('Result', `${name('home')} ${state.setsWon.home}–${state.setsWon.away} ${name('away')}`),
            ...state.sets.filter((x) => x.winner).map((x) => line(`Set ${x.number}`, `${x.score.home}–${x.score.away}`)),
            line('Points', `${state.totalPoints().home}–${state.totalPoints().away}`),
          ];
      }
    };

    return Modal.open(item.kind === 'toss' || item.kind === 'lineup' || item.kind === 'whistle' ? `${item.label} · set ${item.set}` : item.label, (close) =>
      h(
        'div',
        { class: 'flex col gap-2', 'aria-label': 'Phase review' },
        onChange ? null : h('p', { class: 'text-xs text-muted upper' }, 'Viewing only: this cannot be changed'),
        ...body().filter(Boolean),
        onChange
          ? h('button', { class: 'btn btn-primary', onClick: () => (close(), onChange()) }, `Change the ${item.kind}`)
          : null,
      ),
    );
  }
}

/** Deciding set, first team to 8: the teams change courts. Big picture plus where the set stands. */
export class SwitchSidesDialog {
  static open(match) {
    const { state } = match;
    const set = state.current;
    const left = state.leftSide;
    const right = state.rightSide;
    const name = (side) => match.team(side).name;
    const court = (side, onLeft) =>
      h(
        'div',
        {
          class: cx(
            `side-${side}`,
            'switch-court',
            'flex',
            'col',
            'items-center',
            'justify-center',
            'gap-1',
            onLeft && 'slide-from-right',
            !onLeft && 'slide-from-left',
          ),
        },
        h('span', { class: 'text-xl bold truncate' }, name(side)),
        h('span', { class: 'text-xs upper' }, onLeft ? 'Now on the left' : 'Now on the right'),
      );
    const earlier = state.sets.filter((x) => x.winner);
    const row = (label, home, away) =>
      h(
        'div',
        { class: 'flex items-center justify-between gap-3 py-1 border-b' },
        h('span', { class: 'bold tabular side-home text-side' }, String(home)),
        h('span', { class: 'text-sm text-muted text-center grow' }, label),
        h('span', { class: 'bold tabular side-away text-side' }, String(away)),
      );

    return Modal.open('Change sides', (close) =>
      h(
        'div',
        { class: 'flex col gap-3', 'aria-label': 'Change sides' },
        h(
          'div',
          { class: 'switch-graphic flex items-center gap-2', role: 'img', 'aria-label': `${name(left)} now on the left, ${name(right)} on the right` },
          court(left, true),
          h('span', { class: 'switch-arrows', 'aria-hidden': 'true' }, '⇄'),
          court(right, false),
        ),
        h('p', { class: 'text-center bold' }, `Set ${set.number} is at 8: the teams change courts.`),
        h(
          'div',
          { class: 'flex items-center justify-between text-xs upper bold' },
          h('span', { class: 'side-home text-side truncate' }, name('home')),
          h('span', { class: 'side-away text-side truncate' }, name('away')),
        ),
        h(
          'div',
          { class: 'flex col' },
          row('Tie break score', set.score.home, set.score.away),
          row('Sets won', state.setsWon.home, state.setsWon.away),
          ...earlier.map((x) => row(`Set ${x.number}`, x.score.home, x.score.away)),
          row('Timeouts used', set.timeouts.home, set.timeouts.away),
        ),
        h('span', { class: 'text-sm text-muted text-center' }, `${name(set.serving)} to serve`),
        h('button', { class: 'btn btn-primary btn-lg w-full', onClick: close }, 'Teams have changed sides'),
      ),
    );
  }
}

/** Date, venue and referee of a match. Shared info: both roles can fix it. */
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

/**
 * Coach: everything about one on-court player behind a single tap. Grade a touch
 * (0 to 3), substitute now, or queue a substitution for later.
 */
export class PlayerSheet {
  static open(controller, side, playerId, { skills = Object.keys(SKILLS), waiting = false } = {}) {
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
            { class: 'grid cols-5 gap-1 grow' },
            LEVELS.map((level) =>
              h(
                'button',
                {
                  class: 'btn btn-side btn-sm tabular',
                  'aria-label': `${label} ${level.symbol} ${level.name}`,
                  title: level.meaning,
                  disabled: waiting,
                  onClick: () => {
                    if (!controller.scout(side, playerId, skill, level.value)) return;
                    Toast.show(`${label} ${level.symbol} · ${player.label}`);
                    close();
                  },
                },
                level.symbol,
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
        skills.length
          ? section(
              'Scout',
              waiting ? 'Rate the serve first: the other ratings wait until it is recorded.' : null,
              h('ul', { class: 'text-xs text-muted', 'aria-label': 'Levels' }, LEVELS.map((l) => h('li', {}, h('span', { class: 'bold tabular' }, l.symbol), ` ${l.meaning}`))),
              ...skills.map((skill) => scoutRow([skill, SKILLS[skill]])),
            )
          : null,
        section(
          'Substitute now',
          `Substitutions used: ${used} of ${limit ?? 'unlimited'}`,
          state.isLocked(side, playerId)
            ? h('p', { class: 'text-sm text-muted' }, 'Already swapped this set: no further substitutions for this player.')
            : benchGrid((p) => substituteWithCaptain(controller, side, playerId, p.id, { done: close }), limit !== null && used >= limit),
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
    const onCourt = state.current.lineups[side].map((id) => team.player(id)).filter((p) => !p.isGhost);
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
