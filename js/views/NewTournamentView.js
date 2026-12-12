import { h } from '../core/dom.js';
import { Router } from '../core/Router.js';
import { View } from '../core/View.js';
import { MatchupEditor } from '../components/MatchupEditor.js';
import { OrganizerFields } from '../components/OrganizerFields.js';
import { TeamListEditor } from '../components/TeamListEditor.js';
import { Tournament } from '../models/Tournament.js';
import { attempt, field, formShell, rulesetPicker } from './formKit.js';

export class NewTournamentView extends View {
  get title() {
    return 'New tournament';
  }

  render() {
    const name = h('input', { class: 'input', value: 'Club tournament', required: true });
    const venue = h('input', { class: 'input', placeholder: 'e.g. Sports Hall' });
    const organizer = new OrganizerFields();
    const initial = ['Team A', 'Team B', 'Team C', 'Team D'];
    const matchups = new MatchupEditor();
    const library = this.role.canManageTeams
      ? this.ctx.teams.all().sort((a, b) => a.name.localeCompare(b.name))
      : [];
    const teams = new TeamListEditor(initial, {
      library,
      onChange: (entries) => matchups.setTeams(entries),
    });
    matchups.setTeams(teams.entries());
    const rules = rulesetPicker(this.ctx.rulesets, this.role);

    const submit = (event) => {
      event.preventDefault();
      const tournament = attempt(() =>
        Tournament.create({
          name: name.value,
          venue: venue.value,
          ...organizer.read(),
          teamNames: teams.names(),
          matchups: matchups.pairs(),
          sources: new Map(teams.entries().filter((e) => e.team).map((e) => [e.name, e.team])),
          config: rules.selected().toConfig(),
        }),
      );
      if (!tournament) return;
      this.ctx.tournaments.save(tournament);
      Router.go(this.role.path('tournament', tournament.id));
    };

    return formShell(
      'New tournament',
      h(
        'form',
        { class: 'flex col gap-4', onSubmit: submit },
        field('Name', name),
        field('Venue', venue, 'Used for every match of the tournament. You can change it per match.'),
        h('div', { class: 'flex col gap-1' }, organizer.render(), h('span', { class: 'text-xs text-muted' }, 'Shown at the top of every match scoresheet of the tournament.')),
        teams.render(),
        matchups.render(),
        rules.node,
        h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, 'Create tournament'),
      ),
      this.role.href(),
    );
  }
}
