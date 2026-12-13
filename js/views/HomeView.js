import { h } from '../core/dom.js';
import { Router } from '../core/Router.js';
import { View } from '../core/View.js';
import { Tabs } from '../components/Tabs.js';
import { originLabel } from '../models/OnlineIndex.js';
import { Modal } from '../ui/Modal.js';
import { Toast } from '../ui/Toast.js';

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
    if (ctx.online) this.own(ctx.online.on('change', () => this.refresh()));
  }

  /** 'local' (this device's own matches and tournaments) or 'online' (linked to the server). Remembered on the device. */
  get tab() {
    return this.ctx.store.read('vk.homeTab', 'local') === 'online' ? 'online' : 'local';
  }

  set tab(value) {
    this.ctx.store.write('vk.homeTab', value);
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
    const newest = (a, b) => b.createdAt - a.createdAt;
    const allMatches = this.matches.all().filter((m) => !m.tournamentId).sort(newest);
    const allTournaments = this.ctx.tournaments.all().sort(newest);
    // Local items are the device's own and sync never touches them; online ones come from or go to the server.
    const split = (kind, items) => (this.ctx.online ? this.ctx.online.split(kind, items) : { local: items, online: [] });
    const m = split('match', allMatches);
    const t = split('tournament', allTournaments);
    const online = this.tab === 'online';
    const matches = online ? m.online : m.local;
    const tournaments = online ? t.online : t.local;
    const counts = { local: m.local.length + t.local.length, online: m.online.length + t.online.length };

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
      this.ctx.online
        ? new Tabs({
            tabs: [
              { id: 'local', label: `On this device (${counts.local})` },
              { id: 'online', label: `Online (${counts.online})` },
            ],
            active: this.tab,
            onChange: (id) => {
              this.tab = id;
              if (id === 'online') this.#lookUpRemote();
              this.refresh();
            },
          }).render()
        : null,
      online ? this.#onlineStatus() : this.#actions(),
      online ? this.#remoteSection() : null,
      online ? this.#grouped('Matches', 'match', matches, (x) => this.#matchCard(x, true), 'matches') : this.#section('Matches', matches.map((x) => this.#matchCard(x, false)), 'No matches yet.', 'matches'),
      online ? this.#grouped('Tournaments', 'tournament', tournaments, (x) => this.#tournamentCard(x, true), 'tournaments') : this.#section('Tournaments', tournaments.map((x) => this.#tournamentCard(x, false)), 'No tournaments yet.', 'tournaments'),
    );
  }

  /**
   * Local item -> online. Asks where it belongs, because personal and club items are never mixed: Personal, or the club or
   * association registered on the organizer account. The names and numbers of the roster are stored on the server.
   */
  #publish(kind, id, name) {
    const club = this.ctx.backend?.profile?.club ?? null;
    const go = async (scope, close) => {
      close();
      const { backendSchedule, online } = this.ctx;
      online.mark(kind, id, { as: 'owner', club: scope });
      try {
        await backendSchedule.sync();
        Toast.show(`Published${scope ? ` under ${scope}` : ' as personal'}. Find it on the Online tab.`);
      } catch (error) {
        online.forget(kind, id); // it did not leave the device: it stays local
        Toast.error(error.message);
      }
    };
    Modal.open(`Publish ${name} online`, (close) =>
      h(
        'div',
        { class: 'flex col gap-3' },
        h('span', { class: 'text-sm' }, 'Its teams, player names and numbers and the schedule are stored on the server and shown to the people you assign. You choose where it belongs now; this cannot be changed later.'),
        h('button', { class: 'btn btn-side', onClick: () => go(null, close) }, 'Personal'),
        club ? h('button', { class: 'btn btn-side', onClick: () => go(club, close) }, `Club · ${club}`) : h('span', { class: 'text-xs text-muted' }, 'To publish for a club or association, register it on your organizer account.'),
        h('button', { class: 'btn btn-ghost', onClick: close }, 'Cancel'),
      ),
    );
  }

  /** Ask the server which removed matches are still there (in memory only; nothing is stored on this device). */
  #lookUpRemote() {
    const { remote, backend } = this.ctx;
    if (remote && backend?.canSync) remote.refresh().then(() => this.refresh(), () => {});
  }

  /** Matches kept by the organizer on the server that this device no longer holds: read live, not stored. */
  #remoteSection() {
    const listed = this.ctx.remote?.listed ?? [];
    if (!listed.length) return null;
    return h(
      'section',
      { class: 'flex col gap-2', 'aria-label': 'On the server' },
      h('h2', { class: 'text-sm upper text-muted bold' }, 'Finished, kept by the organizer'),
      h('span', { class: 'text-xs text-muted' }, 'These are no longer stored on this device. Opening one reads it from the server and nothing is saved here.'),
      ...listed.map((m) =>
        h(
          'div',
          { class: 'card flex gap-2 items-center justify-between' },
          h('span', { class: 'bold truncate' }, m.title),
          h('button', { class: 'btn btn-sm', onClick: async (e) => {
            e.target.disabled = true;
            try {
              await this.ctx.remote.open(m.id);
              Router.go(`/remote/match/${m.id}`);
            } catch (error) {
              Toast.error(error.message);
              e.target.disabled = false;
            }
          } }, 'View'),
        ),
      ),
    );
  }

  /** An organizer's match that is fully uploaded can be removed from this device right away. */
  #removeFromDevice(match) {
    if (!confirm(`Remove ${match.title} from this device? It stays with the organizer on the server.`)) return;
    try {
      this.ctx.retention.remove(match.id);
      Toast.show('Removed from this device');
    } catch (error) {
      Toast.error(error.message);
    }
  }

  /** Whether this device may publish: signed in as someone who can write online data. */
  get canPublish() {
    const { backend } = this.ctx;
    return Boolean(backend?.canSync && !backend.readOnly && !this.role.follows);
  }

  /** What the Online tab is, whether this device is signed in, and a way to refresh it. */
  #onlineStatus() {
    const { backend, backendSchedule } = this.ctx;
    const profile = backend?.profile;
    const refresh = h('button', { class: 'btn btn-side btn-sm', onClick: async () => {
      refresh.disabled = true;
      try {
        await backend.refreshProfile();
        const { pulled, pushed } = await backendSchedule.sync();
        await this.ctx.remote?.refresh().catch(() => {});
        const n = (o) => o.tournaments + o.matches;
        Toast.show(n(pulled) || n(pushed) ? `Online: ${n(pulled)} received, ${n(pushed)} sent` : 'Online list is up to date');
      } catch (error) {
        Toast.error(error.message);
      } finally {
        refresh.disabled = false;
      }
    } }, 'Refresh');
    return h(
      'section',
      { class: 'card flex col gap-2', 'aria-label': 'Online' },
      h('span', { class: 'text-sm' }, profile ? 'Your published matches and tournaments (personal and each club apart), those an organizer assigned to you, and matches you watch by link. A match assigned to you belongs to its organizer: it is not exported or backed up, and it is removed from this device once it has ended and every event has been uploaded. What is on the other tab stays on this device and is never changed by sync.' : 'Online matches and tournaments are shared by an organizer. Sign in under Settings > Live sync to see yours. Your local ones are on the other tab.'),
      profile ? refresh : h('a', { class: 'btn btn-sm', href: this.role.href('settings') }, 'Open settings'),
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

  /** Online items in their own groups: Personal, one group per club, Assigned to you, Watching. Never merged. */
  #grouped(title, kind, items, card, id) {
    const groups = this.ctx.online.groups(kind, items);
    return h(
      'section',
      { class: 'flex col gap-3', id },
      h('h2', { class: 'text-sm upper text-muted bold' }, title),
      groups.length
        ? groups.map((g) => h('div', { class: 'flex col gap-2', role: 'group', 'aria-label': g.title }, h('h3', { class: 'text-xs bold text-side' }, g.title), ...g.items.map(card)))
        : h('p', { class: 'text-sm text-muted' }, `No online ${title.toLowerCase()} yet.`),
    );
  }

  #section(title, cards, empty, id) {
    return h(
      'section',
      { class: 'flex col gap-3', id },
      h('h2', { class: 'text-sm upper text-muted bold' }, title),
      cards.length ? cards : h('p', { class: 'text-sm text-muted' }, empty),
    );
  }

  #matchCard(match, online = false) {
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
          online ? h('span', { class: 'chip' }, originLabel(this.ctx.online.get('match', match.id))) : null,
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
        this.canPublish && !online && !state.current
          ? h('button', { class: 'btn btn-sm', onClick: () => this.#publish('match', match.id, match.title) }, 'Publish online')
          : null,
        online && this.ctx.retention?.canRemove(match.id)
          ? h('button', { class: 'btn btn-sm', onClick: () => this.#removeFromDevice(match) }, 'Remove from this device')
          : null,
        this.canDeleteMatch && !online &&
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

  #tournamentCard(tournament, online = false) {
    const started = tournament.fixtures.filter((f) => f.matchId).length;
    return h(
      'article',
      { class: 'card flex col gap-3' },
      h(
        'a',
        { class: 'flex col gap-1', href: this.role.href('tournament', tournament.id) },
        h(
          'div',
          { class: 'flex items-center justify-between gap-2' },
          h('span', { class: 'bold truncate' }, tournament.name),
          online ? h('span', { class: 'chip' }, originLabel(this.ctx.online.get('tournament', tournament.id))) : null,
        ),
        h(
          'span',
          { class: 'text-sm text-muted' },
          `${tournament.teams.length} teams · ${started}/${tournament.fixtures.length} matches started`,
        ),
      ),
      this.canPublish && !online ? h('button', { class: 'btn btn-sm self-center', onClick: () => this.#publish('tournament', tournament.id, tournament.name) }, 'Publish online') : null,
      this.canDeleteMatch && !online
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
