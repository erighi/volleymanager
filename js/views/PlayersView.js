import { h } from '../core/dom.js';
import { View } from '../core/View.js';
import { attempt } from './formKit.js';

/**
 * The player library (coach only): everyone you coach, independent of teams. A player can
 * play for several teams; renaming them here renames them in every team.
 */
export class PlayersView extends View {
  constructor(ctx, params) {
    super(ctx, params);
    this.own(ctx.teams.on('change', () => this.refresh()));
  }

  get title() {
    return 'Players';
  }

  render() {
    const { players, teams } = this.ctx;
    const list = players.sorted();
    const name = h('input', { class: 'input grow', placeholder: 'Player name', 'aria-label': 'New player name', required: true });
    const add = (event) => {
      event.preventDefault();
      this.#try(() => players.add(name.value));
    };
    return h(
      'main',
      { class: `side-${this.role.id} flex col gap-5 p-4 mx-auto w-full max-w-lg` },
      h(
        'header',
        { class: 'flex items-center gap-2' },
        h('a', { class: 'btn btn-ghost btn-sm', href: this.role.href(), 'aria-label': 'Back' }, '←'),
        h('h1', { class: 'bold grow' }, 'Players'),
        h('a', { class: 'btn btn-ghost btn-sm', href: this.role.href('teams') }, 'Teams'),
      ),
      h(
        'p',
        { class: 'text-sm text-muted' },
        'Everyone you coach, on their own. Add a player here, then put them in as many teams as you like, with a shirt number for each team.',
      ),
      h(
        'form',
        { class: 'flex items-center gap-2', onSubmit: add },
        name,
        h('button', { class: 'btn btn-side', type: 'submit' }, '+ Add player'),
      ),
      list.length
        ? h('section', { class: 'flex col gap-3', 'aria-label': 'Players' }, ...list.map((p) => this.#row(p, teams.teamsOf(p.id))))
        : h('p', { class: 'card text-sm text-muted' }, 'No players yet. Add your first player above.'),
    );
  }

  #row(player, teams) {
    const input = h('input', {
      class: 'input grow',
      value: player.name,
      'aria-label': `Name of ${player.name}`,
      onChange: () => this.#try(() => this.ctx.players.rename(player.id, input.value)),
    });
    const remove = () => {
      const where = teams.length ? ` They will be removed from ${teams.map((t) => t.name).join(', ')}.` : '';
      if (!confirm(`Delete ${player.name}?${where} Matches already created keep their copy.`)) return;
      this.ctx.teams.removePlayer(player.id);
    };
    return h(
      'article',
      { class: 'card flex col gap-2' },
      h(
        'div',
        { class: 'flex items-center gap-2' },
        input,
        h('button', { class: 'btn btn-sm btn-danger', type: 'button', 'aria-label': `Delete ${player.name}`, onClick: remove }, '✕'),
      ),
      h(
        'span',
        { class: 'text-xs text-muted' },
        teams.length ? `Plays for ${teams.map((t) => `${t.name} #${t.player(player.id).number}${t.player(player.id).position ? ` ${t.player(player.id).position}` : ''}${t.captainId === player.id ? ' (C)' : ''}`).join(' · ')}` : 'Not in a team yet',
      ),
    );
  }

  /** Run a change; a rejected one shows its message and puts the list back as it was. */
  #try(action) {
    if (attempt(() => (action(), true)) === null) this.refresh();
  }
}
