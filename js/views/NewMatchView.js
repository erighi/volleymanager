import { h } from '../core/dom.js';
import { Router } from '../core/Router.js';
import { View } from '../core/View.js';
import { Match } from '../models/Match.js';
import { Player } from '../models/Player.js';
import { SIDES } from '../models/constants.js';
import { DomainError } from '../models/errors.js';
import { Team } from '../models/Team.js';
import { MatchDetailsFields } from '../components/MatchDetailsFields.js';
import { MatchRosterEditor } from '../components/MatchRosterEditor.js';
import { TeamRosterEditor } from '../components/TeamRosterEditor.js';
import { openMatchRosterDialog } from '../ui/MatchRosterDialog.js';
import { attempt, field, formShell, rulesetPicker } from './formKit.js';

/**
 * New match. The scorer enters both rosters: shirt number, name, libero and captain. The coach has no
 * profile, so any team in their library is theirs: they pick one of their teams or create a
 * new one (saved to their teams), set the roster with positions and a captain, and the
 * opponent is just a name.
 */
export class NewMatchView extends View {
  get title() {
    return 'New match';
  }

  render() {
    return this.role.canManageTeams ? this.#coachForm() : this.#scorerForm();
  }

  #scorerForm() {
    const fields = {};
    const rules = rulesetPicker(this.ctx.rulesets, this.role);
    const details = new MatchDetailsFields();
    const signatures = { home: null, away: null }; // the coach or captain's signature of each roster, recorded when the match is created
    const block = (side) => {
      const sideName = side === 'home' ? 'Home team' : 'Away team';
      const legend = h('legend', { class: 'text-sm bold text-side px-2' }, sideName);
      const name = h('input', {
        class: 'input',
        placeholder: 'Team name',
        required: true,
        onInput: () => (legend.textContent = name.value.trim() || sideName), // the team's own name, once it has one
      });
      const roster = new MatchRosterEditor();
      fields[side] = { name, roster };
      // one button per team: the coach taps their own, fills in the roster, saves it, then signs it
      const status = h('span', { class: 'chip tabular' });
      const button = h('button', { class: 'btn grow', type: 'button', 'aria-label': `${sideName} roster`, onClick: () => this.#openRoster(side, fields[side], signatures, paint) }, `${sideName} roster`);
      const paint = () => {
        status.textContent = signatures[side] ? 'Signed' : 'Not signed';
        status.className = `chip tabular${signatures[side] ? ' chip-done' : ''}`;
        button.textContent = `${sideName} roster · ${roster.summary()}`;
      };
      paint();
      return h(
        'fieldset',
        { class: `side-${side} border rounded p-3 flex col gap-3` },
        legend,
        field('Name', name),
        h('div', { class: 'flex items-center gap-2' }, button, status),
      );
    };
    const submit = (event) => {
      event.preventDefault();
      this.#start(event, () => {
        const match = Match.create({
          config: rules.selected().toConfig(),
          home: this.#scorerTeam(fields.home),
          away: this.#scorerTeam(fields.away),
          details: details.read(),
          role: this.role.id,
        });
        for (const side of SIDES) if (signatures[side]) match.record('signRoster', { side, signature: signatures[side] });
        return match;
      });
    };
    return formShell(
      'New match',
      h(
        'form',
        { class: 'flex col gap-4', onSubmit: submit },
        block('home'),
        block('away'),
        this.#detailsAndStart(details, rules),
      ),
      this.role.href(),
    );
  }

  /** The roster of one team in a dialog. Saving it brings up the signature box, so the coach or captain signs what they handed in. */
  #openRoster(side, { name, roster }, signatures, onChange) {
    const title = `${name.value.trim() || (side === 'home' ? 'Home team' : 'Away team')} roster`;
    openMatchRosterDialog({
      title,
      roster,
      save: (entries) =>
        Boolean(
          attempt(() => {
            Team.checkRoster(entries);
            Team.checkMatchRoster(entries);
            signatures[side] = null; // a changed roster needs signing again
            onChange();
            return true;
          }),
        ),
      onSign: (png) => {
        signatures[side] = png;
        onChange();
      },
    });
  }

  /** The scorer's team: shirt number, name, libero, captain. */
  #scorerTeam({ name, roster }) {
    if (!name.value.trim()) throw new DomainError('Give both teams a name');
    const entries = roster.entries();
    Team.checkRoster(entries);
    Team.checkMatchRoster(entries);
    const players = entries.map((e) => new Player({ number: e.number, name: e.name, position: e.position }));
    const captainIndex = entries.findIndex((e) => e.captain);
    return new Team({ name: name.value, players, captainId: players[captainIndex].id });
  }

  #coachForm() {
    const rules = rulesetPicker(this.ctx.rulesets, this.role);
    const details = new MatchDetailsFields();
    const library = this.ctx.teams.all().sort((a, b) => a.name.localeCompare(b.name));
    const mine = 'home'; // the coach scouts their own team: it is the home side, the opponent the away side
    const sides = {}; // per side: name input, the roster editor, what only "our" side shows, the legend, the saved team picked

    const block = (side) => {
      const sideName = side === 'home' ? 'Home' : 'Away';
      const name = h('input', { class: 'input', placeholder: 'Team name', required: true, onInput: () => showOwn() });
      const editor = new TeamRosterEditor(null, this.ctx.players, { selectable: true });
      const state = { name, editor, picked: null };
      const pick = library.length
        ? field(
            'My teams',
            h(
              'select',
              {
                class: 'select',
                'aria-label': `${sideName} team from my teams`,
                onChange: (e) => {
                  state.picked = library.find((t) => t.id === e.target.value) ?? null;
                  if (state.picked) name.value = state.picked.name;
                  editor.setTeam(state.picked);
                  showOwn();
                },
              },
              h('option', { value: '' }, '＋ Create a new team'),
              library.map((t) => h('option', { value: t.id }, t.name)),
            ),
          )
        : null;
      const own = [
        pick,
        editor.render(),
        h(
          'span',
          { class: 'text-xs text-muted' },
          'A new team is added to your teams. A team you pick is never changed: edits here are for this match only.',
        ),
      ].filter(Boolean);
      const legend = h('legend', { class: 'text-sm bold text-side px-2' });
      Object.assign(state, { own, legend, sideName });
      sides[side] = state;
      return h('fieldset', { class: `side-${side} border rounded p-3 flex col gap-3` }, legend, field('Name', name), ...own);
    };

    /** Only our side shows a roster; the opponent is a name. */
    const showOwn = () => {
      for (const side of SIDES) {
        const { own, legend, sideName, name } = sides[side];
        own.forEach((node) => (node.hidden = side !== mine));
        // The team's own name once it has one; "Your team" / "Opponent" until then.
        const role = side === mine ? 'Your team' : 'Opponent';
        legend.textContent = name.value.trim() ? `${name.value.trim()} · ${role.toLowerCase()}` : role;
      }
    };

    const submit = (event) => {
      event.preventDefault();
      this.#start(event, () => {
        const ours = this.#ourTeam(sides[mine]);
        const opponentSide = SIDES.find((s) => s !== mine);
        const opponentName = sides[opponentSide].name.value.trim();
        if (!opponentName) throw new DomainError('Give the opponent a name');
        const opponent = Team.withDefaultRoster(opponentName);
        const created = Match.create({
          config: rules.selected().toConfig(),
          home: mine === 'home' ? ours : opponent,
          away: mine === 'away' ? ours : opponent,
          details: details.read(),
          role: this.role.id,
        });
        created.setMySide(mine);
        return created;
      });
    };

    const view = formShell(
      'New match',
      h(
        'form',
        { class: 'flex col gap-4', onSubmit: submit },
        block('home'),
        block('away'),
        this.#detailsAndStart(details, rules),
      ),
      this.role.href(),
    );
    showOwn();
    return view;
  }

  /**
   * Our team for the match, from the roster editor: every player has a position and one is captain.
   * Picking a saved team copies it (edits stay in the match); a new team is saved to the library first.
   */
  #ourTeam({ name, editor, picked }) {
    const entries = editor.entries();
    Team.checkRoster(entries);
    Team.checkCoachRoster(entries);
    const label = name.value.trim();
    if (!label) throw new DomainError('Give the team a name');
    const roster = {
      players: entries.map((e) => new Player({ id: e.playerId, number: e.number, name: e.name, position: e.position })),
      captainId: entries.find((e) => e.captain).playerId,
    };
    let sourceId = picked?.id;
    if (!picked) {
      const clash = this.ctx.teams.all().find((t) => t.name.toLowerCase() === label.toLowerCase());
      if (clash) throw new DomainError(`You already have a team called "${clash.name}". Pick it from your teams.`);
      sourceId = this.ctx.teams.save(new Team({ name: label, ...roster })).id;
    }
    return new Team({ name: label, sourceId, ...roster });
  }

  #detailsAndStart(details, rules) {
    return [
      h(
        'fieldset',
        { class: 'border rounded p-3 flex col gap-3' },
        h('legend', { class: 'text-sm bold px-2' }, 'Match details'),
        details.render(),
      ),
      rules.node,
      h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, 'Start match'),
    ];
  }

  #start(event, build) {
    const match = attempt(build);
    if (!match) return;
    this.matches.create(match);
    Router.go(this.role.path('match', match.id));
  }
}
