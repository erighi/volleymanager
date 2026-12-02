import { h } from '../core/dom.js';
import { View } from '../core/View.js';

export class HomeView extends View {
  constructor(ctx, params) {
    super(ctx, params);
    this.own(ctx.matches.on('change', () => this.refresh())).own(
      ctx.tournaments.on('change', () => this.refresh()),
    );
  }

  get title() {
    return 'Volley Keeper';
  }

  render() {
    const matches = this.ctx.matches
      .all()
      .filter((m) => !m.tournamentId)
      .sort((a, b) => b.createdAt - a.createdAt);
    const tournaments = this.ctx.tournaments.all().sort((a, b) => b.createdAt - a.createdAt);

    return h(
      'main',
      { class: 'flex col gap-5 p-4 mx-auto w-full max-w-lg' },
      h(
        'header',
        { class: 'flex col gap-1 py-3' },
        h('h1', { class: 'text-xl bold' }, '🏐 Volley Keeper'),
        h('p', { class: 'text-sm text-muted' }, 'Score matches, coach from the bench, run tournaments. Works offline.'),
      ),
      h(
        'div',
        { class: 'grid cols-2 gap-3' },
        h('a', { class: 'btn btn-primary btn-lg', href: '#/new-match' }, 'New match'),
        h('a', { class: 'btn btn-lg', href: '#/new-tournament' }, 'New tournament'),
      ),
      this.#section('Matches', matches.map((m) => this.#matchCard(m)), 'No matches yet. Start one above.'),
      this.#section('Tournaments', tournaments.map((t) => this.#tournamentCard(t)), 'No tournaments yet.'),
    );
  }

  #section(title, cards, empty) {
    return h(
      'section',
      { class: 'flex col gap-3' },
      h('h2', { class: 'text-sm upper text-muted bold' }, title),
      cards.length ? cards : h('p', { class: 'text-sm text-muted' }, empty),
    );
  }

  #matchCard(match) {
    const { state } = match;
    const status =
      state.status === 'finished'
        ? h('span', { class: 'chip chip-done' }, 'Final')
        : h('span', { class: 'chip chip-live' }, 'In progress');

    return h(
      'article',
      { class: 'card flex col gap-3' },
      h(
        'a',
        { class: 'flex col gap-2', href: `#/match/${match.id}/scorer` },
        h(
          'div',
          { class: 'flex justify-between items-center gap-2' },
          h('span', { class: 'bold truncate' }, match.title),
          status,
        ),
        h(
          'span',
          { class: 'text-sm text-muted tabular' },
          `Sets ${state.setsWon.home}–${state.setsWon.away} · Set ${state.current.number}: ${state.current.score.home}–${state.current.score.away}`,
        ),
      ),
      h(
        'div',
        { class: 'flex gap-2' },
        h('a', { class: 'btn btn-sm grow', href: `#/match/${match.id}/scorer` }, 'Scorer'),
        h('a', { class: 'btn btn-sm grow', href: `#/match/${match.id}/coach` }, 'Coach'),
        h(
          'button',
          {
            class: 'btn btn-sm btn-danger',
            'aria-label': `Delete ${match.title}`,
            onClick: () => confirm(`Delete ${match.title}?`) && this.ctx.matches.remove(match.id),
          },
          'Delete',
        ),
      ),
    );
  }

  #tournamentCard(tournament) {
    const played = tournament.fixtures.filter((f) => f.matchId).length;
    return h(
      'article',
      { class: 'card flex col gap-3' },
      h(
        'a',
        { class: 'flex col gap-1', href: `#/tournament/${tournament.id}` },
        h('span', { class: 'bold' }, tournament.name),
        h(
          'span',
          { class: 'text-sm text-muted' },
          `${tournament.teams.length} teams · ${played}/${tournament.fixtures.length} matches started`,
        ),
      ),
      h(
        'button',
        {
          class: 'btn btn-sm btn-danger self-center',
          onClick: () => {
            if (!confirm(`Delete ${tournament.name} and its matches?`)) return;
            tournament.fixtures.forEach((f) => f.matchId && this.ctx.matches.remove(f.matchId));
            this.ctx.tournaments.remove(tournament.id);
          },
        },
        'Delete tournament',
      ),
    );
  }
}
