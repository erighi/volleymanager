import { cx, h } from '../core/dom.js';
import { Router } from '../core/Router.js';
import { View } from '../core/View.js';
import { Match } from '../models/Match.js';
import { MatchDetails } from '../models/MatchDetails.js';
import { RosterDialog } from '../ui/dialogs.js';
import { Modal } from '../ui/Modal.js';
import { Toast } from '../ui/Toast.js';

export class TournamentView extends View {
  constructor(ctx, params) {
    super(ctx, params);
    this.tournament = ctx.tournaments.get(params.id);
    this.own(this.matches.on('change', () => this.refresh())).own(
      ctx.tournaments.on('change', () => {
        this.tournament = ctx.tournaments.get(params.id);
        this.refresh();
      }),
    );
  }

  get title() {
    return this.tournament?.name ?? 'Tournament';
  }

  /** Label on a started fixture's button: scorers score, coaches follow. */
  get openLabel() {
    if (this.readOnly) return 'Watch';
    return this.role.id === 'scorer' ? 'Score' : 'Scout';
  }

  /** A read-only role (the spectator) can follow fixtures but not start them or change rosters. */
  get readOnly() {
    return Boolean(this.role.follows);
  }

  render() {
    const t = this.tournament;
    if (!t) {
      return h(
        'main',
        { class: 'flex col gap-4 p-4 items-center' },
        h('h1', {}, 'Tournament not found'),
        h('a', { class: 'btn btn-primary', href: this.role.href() }, 'Home'),
      );
    }
    const matches = new Map(this.matches.all().map((m) => [m.id, m]));

    return h(
      'main',
      { class: 'flex col gap-5 p-4 mx-auto w-full max-w-lg' },
      h(
        'header',
        { class: 'flex items-center gap-2' },
        h('a', { class: 'btn btn-ghost btn-back', href: this.role.href(), 'aria-label': 'Back' }, '←'),
        h('h1', { class: 'bold truncate' }, t.name),
      ),
      this.#ruleset(t),
      this.#teams(t),
      this.#standings(t, matches),
      this.#fixtures(t, matches),
    );
  }

  #ruleset(t) {
    return h(
      'section',
      { class: 'card flex col gap-1' },
      h('h2', { class: 'text-sm upper text-muted bold' }, 'Ruleset'),
      h('span', { class: 'bold' }, t.config.name),
      h('span', { class: 'text-sm text-muted' }, t.config.summary()),
    );
  }

  #standings(t, matches) {
    const rows = t.standings(matches);
    return h(
      'section',
      { class: 'card flex col gap-3 overflow-auto' },
      h('h2', { class: 'text-sm upper text-muted bold' }, 'Standings'),
      h(
        'table',
        { class: 'table text-sm tabular' },
        h(
          'thead',
          {},
          h(
            'tr',
            {},
            ...['Team', 'P', 'W', 'L', 'Sets', 'Pts'].map((label) => h('th', {}, label)),
          ),
        ),
        h(
          'tbody',
          {},
          rows.map((r, index) =>
            h(
              'tr',
              { class: cx(index === 0 && r.played > 0 && 'is-leader') },
              h('td', { class: 'truncate' }, r.team.name),
              h('td', {}, String(r.played)),
              h('td', {}, String(r.wins)),
              h('td', {}, String(r.losses)),
              h('td', {}, `${r.setsFor}–${r.setsAgainst}`),
              h('td', { class: 'bold' }, String(r.points)),
            ),
          ),
        ),
      ),
    );
  }

  #fixtures(t, matches) {
    return h(
      'section',
      { class: 'flex col gap-3' },
      h(
        'div',
        { class: 'flex items-center gap-2' },
        h('h2', { class: 'text-sm upper text-muted bold grow' }, 'Fixtures'),
        this.readOnly ? null : h('a', { class: 'btn btn-sm', href: this.role.href('tournament', t.id, 'qr') }, 'Court QR codes'),
      ),
      t.rounds().map(([round, fixtures]) =>
        h(
          'div',
          { class: 'flex col gap-2' },
          t.format === 'custom' ? null : h('h3', { class: 'text-xs text-muted upper' }, `Round ${round}`),
          fixtures.map((fixture) => this.#fixture(t, fixture, matches.get(fixture.matchId))),
        ),
      ),
    );
  }

  #fixture(t, fixture, match) {
    const home = t.team(fixture.homeId);
    const away = t.team(fixture.awayId);
    const names = h(
      'span',
      { class: 'grow truncate text-sm' },
      h('span', { class: 'bold' }, home.name),
      ' vs ',
      h('span', { class: 'bold' }, away.name),
    );

    if (!match) {
      return h(
        'div',
        { class: 'card p-3 flex items-center gap-3' },
        h('div', { class: 'flex col grow gap-1 truncate' }, names, this.#when(t, fixture, null)),
        this.readOnly
          ? h('span', { class: 'chip' }, 'Not started')
          : h('button', { class: 'btn btn-primary btn-sm', onClick: () => this.#start(t, fixture) }, 'Start'),
      );
    }

    const { state } = match;
    const finished = state.status === 'finished';
    return h(
      'div',
      { class: 'card p-3 flex col gap-2' },
      h(
        'div',
        { class: 'flex items-center gap-3' },
        names,
        h(
          'span',
          { class: cx('chip tabular', finished ? 'chip-done' : 'chip-live') },
          `${state.setsWon.home}–${state.setsWon.away}`,
        ),
      ),
      this.#when(t, fixture, match),
      h(
        'div',
        { class: 'flex gap-2' },
        h('a', { class: 'btn btn-sm grow', href: this.role.href('match', match.id) }, this.openLabel),
      ),
    );
  }

  /** The date and time of a fixture (its match's once started), with a button to change it. */
  #when(t, fixture, match) {
    const date = match ? match.details.date : fixture.date ?? null;
    const label = [new MatchDetails({ date }).dateLabel, (match ? match.details.court : fixture.court) ? `Court ${match ? match.details.court : fixture.court}` : ''].filter(Boolean).join(' · ');
    return h(
      'div',
      { class: 'flex items-center gap-2 text-xs text-muted', 'aria-label': 'Date and time' },
      h('span', { class: 'grow' }, label || 'No date set'),
      this.readOnly ? null : h('button', { class: 'btn btn-ghost btn-sm', onClick: () => this.#editDate(t, fixture, match) }, 'Edit date and court'),
    );
  }

  #editDate(t, fixture, match) {
    const input = h('input', { class: 'input', type: 'datetime-local', 'aria-label': 'Date and time', value: (match ? match.details.date : fixture.date) ?? '' });
    const court = h('input', { class: 'input', type: 'text', 'aria-label': 'Court', placeholder: 'e.g. 3', maxlength: '12', value: (match ? match.details.court : fixture.court) ?? '' });
    Modal.open('Date, time and court', (close) =>
      h(
        'form',
        {
          class: 'flex col gap-3',
          onSubmit: (event) => {
            event.preventDefault();
            const date = input.value || null;
            try {
              const details = match ? match.details.with({ date, court: court.value }) : new MatchDetails({ date });
              fixture.date = date;
              fixture.court = court.value.trim();
              this.ctx.tournaments.save(t);
              if (match) {
                match.details = details; // the match's shared info follows the fixture
                this.matches.saveInfo(match);
              }
              close();
              this.refresh();
            } catch (error) {
              Toast.error(error.message);
            }
          },
        },
        h('label', { class: 'flex col gap-1' }, h('span', { class: 'text-sm text-muted' }, 'Date and time'), input),
        h('label', { class: 'flex col gap-1' }, h('span', { class: 'text-sm text-muted' }, 'Court'), court),
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Save'),
      ),
    );
  }

  #start(t, fixture) {
    const match = Match.create({
      config: t.config,
      home: t.team(fixture.homeId),
      away: t.team(fixture.awayId),
      tournamentId: t.id,
      fixtureId: fixture.id,
      details: new MatchDetails({
        date: fixture.date ?? MatchDetails.nowLocal(),
        venue: t.venue,
        organizer: t.organizer,
        organizerLogo: t.organizerLogo,
        matchNumber: String(t.fixtures.indexOf(fixture) + 1),
        court: fixture.court ?? '',
        matchType: t.format === 'custom' ? '' : `Round ${fixture.round}`,
      }),
      role: this.role.id,
    });
    fixture.matchId = match.id;
    this.matches.create(match);
    this.ctx.tournaments.save(t);
    Router.go(this.role.path('match', match.id));
  }

  #teams(t) {
    return h(
      'section',
      { class: 'flex col gap-3' },
      h('h2', { class: 'text-sm upper text-muted bold' }, 'Teams'),
      t.teams.map((team) =>
        h(
          'div',
          { class: 'card p-3 flex items-center gap-3' },
          h('span', { class: 'grow truncate bold' }, team.name),
          h('span', { class: 'text-xs text-muted' }, `${team.players.length} players`),
          this.readOnly
            ? null
            : h(
            'button',
            {
              class: 'btn btn-sm',
              onClick: () =>
                RosterDialog.open(team, () => {
                  this.ctx.tournaments.save(t);
                  Toast.show('Tournament roster saved. Applies to matches not yet started; your saved team is unchanged.');
                }),
            },
            'Roster',
          ),
        ),
      ),
    );
  }
}
