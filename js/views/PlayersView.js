import { cx, h } from '../core/dom.js';
import { View } from '../core/View.js';
import { POSITIONS } from '../models/constants.js';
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
    const number = h('input', { class: 'input w-20', type: 'number', min: '1', max: '99', placeholder: '#', 'aria-label': 'Default shirt number' });
    const chosen = new Set();
    const positionButtons = h(
      'div',
      { class: 'flex gap-1', role: 'group', 'aria-label': 'Positions' },
      Object.keys(POSITIONS).map((code) =>
        h('button', {
          class: 'btn btn-sm',
          type: 'button',
          title: POSITIONS[code],
          'aria-pressed': 'false',
          onClick: (event) => {
            const on = !chosen.has(code);
            on ? chosen.add(code) : chosen.delete(code);
            event.currentTarget.setAttribute('aria-pressed', String(on));
            event.currentTarget.classList.toggle('btn-side', on);
          },
        }, code),
      ),
    );
    const add = (event) => {
      event.preventDefault();
      this.#try(() => players.add(name.value, { number: number.value === '' ? null : Number(number.value), positions: [...chosen] }));
    };
    return h(
      'main',
      { class: `side-${this.role.id} flex col gap-5 p-4 mx-auto w-full max-w-lg` },
      h(
        'header',
        { class: 'flex items-center gap-2' },
        h('a', { class: 'btn btn-ghost btn-back', href: this.role.href(), 'aria-label': 'Back' }, '←'),
        h('h1', { class: 'bold grow' }, 'Players'),
        h('a', { class: 'btn btn-ghost btn-sm', href: this.role.href('teams') }, 'Teams'),
      ),
      h(
        'p',
        { class: 'text-sm text-muted' },
        'Everyone you coach, on their own. Add a player here, give them a usual shirt number and positions (one or several), then put them in as many teams as you like. A team starts from those and you can change them per team.',
      ),
      h(
        'form',
        { class: 'flex col gap-2', onSubmit: add },
        h('div', { class: 'flex items-center gap-2' }, number, name),
        h('div', { class: 'flex items-center justify-between gap-2' }, positionButtons, h('button', { class: 'btn btn-side', type: 'submit' }, '+ Add player')),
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
    const shirt = h('input', {
      class: 'input w-20',
      type: 'number',
      min: '1',
      max: '99',
      value: player.number ?? '',
      placeholder: '#',
      'aria-label': `Default shirt number of ${player.name}`,
      onChange: () => this.#try(() => this.ctx.players.setDefaults(player.id, { number: shirt.value === '' ? null : Number(shirt.value) })),
    });
    const positions = h(
      'div',
      { class: 'flex gap-1', role: 'group', 'aria-label': `Positions of ${player.name}` },
      Object.keys(POSITIONS).map((code) => {
        const on = player.positions.includes(code);
        return h(
          'button',
          {
            class: cx('btn', 'btn-sm', on && 'btn-side'),
            type: 'button',
            title: POSITIONS[code],
            'aria-pressed': String(on),
            onClick: () => {
              const next = on ? player.positions.filter((c) => c !== code) : [...player.positions, code];
              this.#try(() => this.ctx.players.setDefaults(player.id, { positions: next }));
              this.refresh();
            },
          },
          code,
        );
      }),
    );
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
        shirt,
        input,
        h('button', { class: 'btn btn-sm btn-danger', type: 'button', 'aria-label': `Delete ${player.name}`, onClick: remove }, '✕'),
      ),
      positions,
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
