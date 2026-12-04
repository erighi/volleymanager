import { h } from '../core/dom.js';
import { Router } from '../core/Router.js';
import { View } from '../core/View.js';
import { TeamRosterEditor } from '../components/TeamRosterEditor.js';
import { Player } from '../models/Player.js';
import { Team } from '../models/Team.js';
import { DomainError } from '../models/errors.js';
import { attempt, field, formShell } from './formKit.js';

/** Create or edit one team and who plays for it (coach only). Route has no :id for a new team. */
export class TeamFormView extends View {
  constructor(ctx, params) {
    super(ctx, params);
    this.team = params.id ? ctx.teams.get(params.id) : null;
  }

  get title() {
    return this.team ? this.team.name : 'New team';
  }

  render() {
    const editing = Boolean(this.team);
    if (this.params.id && !this.team) {
      return h(
        'main',
        { class: 'flex col gap-4 p-4 items-center' },
        h('h1', {}, 'Team not found'),
        h('a', { class: 'btn btn-primary', href: this.role.href('teams') }, 'Teams'),
      );
    }

    const name = h('input', { class: 'input', value: this.team?.name ?? '', required: true, placeholder: 'Team name' });
    const players = new TeamRosterEditor(this.team, this.ctx.players);

    const submit = (event) => {
      event.preventDefault();
      const saved = attempt(() => {
        const entries = players.entries();
        Team.checkRoster(entries);
        Team.checkCoachRoster(entries);
        const label = name.value.trim();
        if (!label) throw new DomainError('Give the team a name');
        const clash = this.ctx.teams
          .all()
          .find((t) => t.id !== this.team?.id && t.name.toLowerCase() === label.toLowerCase());
        if (clash) throw new DomainError(`You already have a team called "${clash.name}"`);
        const team = this.team ?? new Team({ name: label });
        team.name = label;
        team.players = entries.map((e) => new Player({ id: e.playerId, number: e.number, name: e.name, position: e.position }));
        team.captainId = entries.find((e) => e.captain).playerId;
        return this.ctx.teams.save(team);
      });
      if (saved) Router.go(this.role.path('teams'));
    };

    const remove = () => {
      if (!confirm(`Delete ${this.team.name}? Matches and tournaments already created keep their copy.`)) return;
      this.ctx.teams.remove(this.team.id);
      Router.go(this.role.path('teams'));
    };

    return formShell(
      editing ? 'Edit team' : 'New team',
      h(
        'form',
        { class: 'flex col gap-4', onSubmit: submit },
        field('Name', name),
        players.render(),
        h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, editing ? 'Save team' : 'Create team'),
        editing
          ? h('button', { class: 'btn btn-danger', type: 'button', onClick: remove }, 'Delete team')
          : null,
      ),
      this.role.href('teams'),
    );
  }
}
