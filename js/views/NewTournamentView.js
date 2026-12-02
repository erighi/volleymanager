import { h } from '../core/dom.js';
import { Router } from '../core/Router.js';
import { View } from '../core/View.js';
import { Tournament } from '../models/Tournament.js';
import { attempt, field, formatSelect, formShell, readConfig } from './formKit.js';

export class NewTournamentView extends View {
  get title() {
    return 'New tournament';
  }

  render() {
    const name = h('input', { class: 'input', value: 'Club tournament', required: true });
    const teams = h('textarea', {
      class: 'textarea',
      rows: 8,
      value: 'Team A\nTeam B\nTeam C\nTeam D',
    });
    const format = formatSelect(3);

    const submit = (event) => {
      event.preventDefault();
      const tournament = attempt(() =>
        Tournament.create({
          name: name.value,
          teamNames: teams.value.split('\n'),
          config: readConfig(format),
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
        field('Teams', teams, 'One team per line. Everyone plays everyone once (round robin).'),
        field('Match format', format),
        h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, 'Create tournament'),
      ),
      this.role.href(),
    );
  }
}
