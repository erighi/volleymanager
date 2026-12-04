import { h } from '../core/dom.js';
import { Router } from '../core/Router.js';
import { View } from '../core/View.js';
import { Match } from '../models/Match.js';
import { Team } from '../models/Team.js';
import { MatchDetailsFields } from '../components/MatchDetailsFields.js';
import { attempt, field, formShell, rulesetPicker } from './formKit.js';

export class NewMatchView extends View {
  get title() {
    return 'New match';
  }

  render() {
    const defaultRoster = Team.withDefaultRoster('x').rosterText;
    const home = h('input', { class: 'input', value: 'Home', required: true });
    const away = h('input', { class: 'input', value: 'Away', required: true });
    const homeRoster = h('textarea', { class: 'textarea', value: defaultRoster });
    const awayRoster = h('textarea', { class: 'textarea', value: defaultRoster });
    const rules = rulesetPicker(this.ctx.rulesets, this.role);
    const details = new MatchDetailsFields();
    // Only the role that owns the team library can use it. The scorer's teams come from the match.
    const library = this.role.canManageTeams
      ? this.ctx.teams.all().sort((a, b) => a.name.localeCompare(b.name))
      : [];
    const chosen = { home: null, away: null }; // library team behind each side, if any
    /** "My teams" dropdown: copies a library team's name and roster into the fields. */
    const picker = (side, name, roster, label) => {
      if (!library.length) return null;
      const select = h(
        'select',
        {
          class: 'select',
          'aria-label': label,
          onChange: () => {
            const team = library.find((t) => t.id === select.value) ?? null;
            chosen[side] = team;
            if (!team) return;
            name.value = team.name;
            roster.value = team.rosterText;
          },
        },
        h('option', { value: '' }, 'Type a team…'),
        library.map((t) => h('option', { value: t.id }, t.name)),
      );
      return field('My teams', select);
    };

    const teamBlock = (side, name, roster) =>
      h(
        'fieldset',
        { class: `side-${side} border rounded p-3 flex col gap-3` },
        h('legend', { class: 'text-sm bold text-side px-2' }, side === 'home' ? 'Home team' : 'Away team'),
        picker(side, name, roster, `${side === 'home' ? 'Home' : 'Away'} team from my teams`),
        field('Name', name),
        field(
          'Roster for this match',
          roster,
          `One per line: shirt number, then name. The first six start.${this.role.canManageTeams ? ' Changes here do not change your saved team.' : ''}`,
        ),
      );

    const submit = (event) => {
      event.preventDefault();
      const match = attempt(() => {
        const config = rules.selected().toConfig();
        const homeTeam = this.#matchTeam(chosen.home, home.value, homeRoster.value);
        const awayTeam = this.#matchTeam(chosen.away, away.value, awayRoster.value);
        return Match.create({
          config,
          home: homeTeam,
          away: awayTeam,
          details: details.read(),
          role: this.role.id,
        });
      });
      if (!match) return;
      this.matches.create(match);
      Router.go(this.role.path('match', match.id));
    };

    return formShell(
      'New match',
      h(
        'form',
        { class: 'flex col gap-4', onSubmit: submit },
        teamBlock('home', home, homeRoster),
        teamBlock('away', away, awayRoster),
        h(
          'fieldset',
          { class: 'border rounded p-3 flex col gap-3' },
          h('legend', { class: 'text-sm bold px-2' }, 'Match details'),
          details.render(),
        ),
        rules.node,
        h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, 'Start match'),
      ),
      this.role.href(),
    );
  }

  /** Match team from the typed fields; keeps the library link and player ids when a saved team was picked. */
  #matchTeam(libraryTeam, name, rosterText) {
    if (!libraryTeam) return Team.fromRoster(name, rosterText);
    const team = libraryTeam.snapshot();
    team.name = name.trim() || team.name;
    team.setRoster(Team.parseRoster(rosterText));
    return team;
  }
}
