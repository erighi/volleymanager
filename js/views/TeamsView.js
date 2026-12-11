import { h } from '../core/dom.js';
import { View } from '../core/View.js';

/** The team library (coach only): every team and its players, ready to reuse. */
export class TeamsView extends View {
  constructor(ctx, params) {
    super(ctx, params);
    this.own(ctx.teams.on('change', () => this.refresh()));
  }

  get title() {
    return 'Teams';
  }

  render() {
    const teams = this.ctx.teams.all().sort((a, b) => a.name.localeCompare(b.name));
    return h(
      'main',
      { class: `side-${this.role.id} flex col gap-5 p-4 mx-auto w-full max-w-lg` },
      h(
        'header',
        { class: 'flex items-center gap-2' },
        h('a', { class: 'btn btn-ghost btn-back', href: this.role.href(), 'aria-label': 'Back' }, '←'),
        h('h1', { class: 'bold grow' }, 'Teams'),
        h('a', { class: 'btn btn-ghost btn-sm', href: this.role.href('players') }, 'Players'),
        h('a', { class: 'btn btn-side btn-sm', href: this.role.href('teams', 'new') }, '+ New team'),
      ),
      h(
        'p',
        { class: 'text-sm text-muted' },
        'Your own teams. A team lists players from your players, each with a shirt number, and the same player can be in several teams. Pick a team when you create a match or a tournament; each match gets its own roster, which can differ from the saved team. Editing a team never changes a match already created.',
      ),
      teams.length
        ? h('section', { class: 'flex col gap-3' }, ...teams.map((team) => this.#card(team)))
        : h('p', { class: 'card text-sm text-muted' }, 'No teams yet. Create your first team.'),
    );
  }

  #card(team) {
    return h(
      'a',
      { class: 'card flex col gap-1', href: this.role.href('teams', team.id) },
      h(
        'div',
        { class: 'flex items-center justify-between gap-2' },
        h('span', { class: 'bold truncate' }, team.name),
        h('span', { class: 'chip tabular' }, `${team.players.length} players`),
      ),
      h(
        'span',
        { class: 'text-xs text-muted truncate' },
        team.players.map((p) => `${p.label}${p.position ? ` ${p.position}` : ''}${team.captainId === p.id ? ' (C)' : ''}`).join(' · '),
      ),
    );
  }
}
