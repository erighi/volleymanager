import { h } from '../core/dom.js';
import { View } from '../core/View.js';

/**
 * Role home: matches and tournaments. Shared layout; each role's subclass
 * (ScorerHomeView, CoachHomeView) decides what it can do here via the hooks.
 */
export class HomeView extends View {
  constructor(ctx, params) {
    super(ctx, params);
    this.own(this.matches.on('change', () => this.refresh())).own(
      ctx.tournaments.on('change', () => this.refresh()),
    );
  }

  // ---- hooks ------------------------------------------------------------
  get canCreateMatch() {
    return true;
  }
  get canCreateTournament() {
    return true;
  }
  get canDeleteMatch() {
    return true;
  }
  /** Settings have a screen only for the roles that record. */
  get hasSettings() {
    return true;
  }
  /** Label on a match card's main button. */
  get openLabel() {
    return 'Open';
  }

  get title() {
    return `Volley Keeper · ${this.role.label}`;
  }

  render() {
    const { role } = this;
    const matches = this.matches
      .all()
      .filter((m) => !m.tournamentId)
      .sort((a, b) => b.createdAt - a.createdAt);
    const tournaments = this.ctx.tournaments.all().sort((a, b) => b.createdAt - a.createdAt);

    return h(
      'main',
      { class: `side-${role.id} flex col gap-5 p-4 mx-auto w-full max-w-lg` },
      h(
        'header',
        { class: 'flex col gap-2 py-3' },
        h(
          'div',
          { class: 'flex items-center justify-between gap-3' },
          h('h1', { class: 'text-xl bold' }, '🏐 Volley Keeper'),
          h('span', { class: 'chip chip-role' }, `${role.icon} ${role.label}`),
        ),
        h('p', { class: 'text-sm text-muted' }, role.tagline),
        h(
          'div',
          { class: 'flex gap-4 text-xs bold text-side' },
          h('a', { href: '#/' }, 'Switch view'),
          this.hasSettings ? h('a', { href: role.href('settings') }, 'Settings') : null,
        ),
      ),
      this.#manage(matches, tournaments),
      this.#actions(),
      this.#section('Matches', matches.map((m) => this.#matchCard(m)), 'No matches yet.', 'matches'),
      this.#section('Tournaments', tournaments.map((t) => this.#tournamentCard(t)), 'No tournaments yet.', 'tournaments'),
    );
  }

  /** The coach's manage menu: players, teams, matches and tournaments, each with a count. */
  #manage(matches, tournaments) {
    if (!this.role.canManageTeams) return null;
    const jump = (id) => (event) => {
      event.preventDefault();
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    const tile = (label, count, attrs) =>
      h(
        'a',
        { class: 'card flex col gap-1', ...attrs },
        h('span', { class: 'bold' }, label),
        h('span', { class: 'text-sm text-muted tabular' }, String(count)),
      );
    return h(
      'nav',
      { class: 'flex col gap-3', 'aria-label': 'Manage' },
      h('h2', { class: 'text-sm upper text-muted bold' }, 'Manage'),
      h(
        'div',
        { class: 'grid cols-2 gap-3' },
        tile('Players', this.ctx.players.all().length, { href: this.role.href('players') }),
        tile('Teams', this.ctx.teams.all().length, { href: this.role.href('teams') }),
        tile('Matches', matches.length, { href: '#matches', onClick: jump('matches') }),
        tile('Tournaments', tournaments.length, { href: '#tournaments', onClick: jump('tournaments') }),
      ),
    );
  }

  #actions() {
    const actions = [
      this.canCreateMatch &&
        h('a', { class: 'btn btn-side btn-lg', href: this.role.href('new-match') }, 'New match'),
      this.canCreateTournament &&
        h('a', { class: 'btn btn-lg', href: this.role.href('new-tournament') }, 'New tournament'),
    ].filter(Boolean);
    return actions.length ? h('div', { class: 'grid cols-2 gap-3' }, ...actions) : null;
  }

  #section(title, cards, empty, id) {
    return h(
      'section',
      { class: 'flex col gap-3', id },
      h('h2', { class: 'text-sm upper text-muted bold' }, title),
      cards.length ? cards : h('p', { class: 'text-sm text-muted' }, empty),
    );
  }

  #matchCard(match) {
    const { state } = match;
    const started = Boolean(state.current);
    const status =
      state.status === 'finished'
        ? h('span', { class: 'chip chip-done' }, 'Final')
        : started
          ? h('span', { class: 'chip chip-live' }, 'In progress')
          : h('span', { class: 'chip' }, 'Not started');
    const progress = started
      ? `${match.config.name} · Sets ${state.setsWon.home}–${state.setsWon.away} · Set ${state.current.number}: ${state.current.score.home}–${state.current.score.away}`
      : `${match.config.name} · Waiting for the ${state.phase}`;

    return h(
      'article',
      { class: 'card flex col gap-3' },
      h(
        'div',
        { class: 'flex col gap-2' },
        h(
          'div',
          { class: 'flex justify-between items-center gap-2' },
          h('span', { class: 'bold truncate' }, match.title),
          status,
        ),
        match.details.line ? h('span', { class: 'text-xs text-muted truncate' }, match.details.line) : null,
        h(
          'span',
          { class: 'text-sm text-muted tabular' },
          progress,
        ),
      ),
      h(
        'div',
        { class: 'flex gap-2' },
        h('a', { class: 'btn btn-side btn-sm grow', href: this.role.href('match', match.id) }, this.openLabel),
        this.canDeleteMatch &&
          h(
            'button',
            {
              class: 'btn btn-sm btn-danger',
              'aria-label': `Delete ${match.title}`,
              onClick: () =>
                confirm(`Delete ${match.title}? This removes the scorer's and the coach's records.`) &&
                this.matches.remove(match.id),
            },
            'Delete',
          ),
      ),
    );
  }

  #tournamentCard(tournament) {
    const started = tournament.fixtures.filter((f) => f.matchId).length;
    return h(
      'article',
      { class: 'card flex col gap-3' },
      h(
        'a',
        { class: 'flex col gap-1', href: this.role.href('tournament', tournament.id) },
        h('span', { class: 'bold' }, tournament.name),
        h(
          'span',
          { class: 'text-sm text-muted' },
          `${tournament.teams.length} teams · ${started}/${tournament.fixtures.length} matches started`,
        ),
      ),
      this.canDeleteMatch
        ? h(
            'button',
            {
              class: 'btn btn-sm btn-danger self-center',
              onClick: () => {
                if (!confirm(`Delete ${tournament.name} and its matches?`)) return;
                tournament.fixtures.forEach((f) => f.matchId && this.matches.remove(f.matchId));
                this.ctx.tournaments.remove(tournament.id);
              },
            },
            'Delete tournament',
          )
        : null,
    );
  }
}
