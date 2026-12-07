import { Component } from '../core/Component.js';
import { cx, h } from '../core/dom.js';
import { clockTime } from '../core/time.js';
import { SIDES } from '../models/constants.js';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

/**
 * The official scoresheet, read from the match record: who played, how each set started
 * (lineups, first whistle), how the points ran, every timeout and substitution with the
 * score at that moment, and the result. Read-only; it only presents what the log holds.
 * Laid out for a landscape page (the match on the left, the sets table on the right, then
 * one row per set, the team on the left of the court first), so it reads the same on a wide screen and on a printed A3 landscape sheet.
 */
export class ScoreSheet extends Component {
  /** `tournament` (when the match belongs to one) fills in what the match itself leaves blank. */
  constructor(match, tournament = null) {
    super();
    this.match = match;
    this.tournament = tournament;
  }

  render() {
    const { match } = this;
    const { state } = match;
    return h(
      'div',
      { class: 'sheet flex col gap-4', 'aria-label': 'Scoresheet' },
      this.#recap(),
      h(
        'div',
        { class: 'sheet-body' },
        h(
          'div',
          { class: 'sheet-main flex col gap-4' },
          h('div', { class: 'sheet-top' }, this.#header(), this.#summary()),
          this.#sets(),
          this.#notes(),
        ),
        this.#rosters(),
      ),
    );
  }

  /** Both rosters on one 4-column, 18-row table, with the signature boxes at the bottom. */
  #rosters() {
    const teams = SIDES.map((side) => this.match.team(side));
    const field = teams.map((t) => t.players.filter((p) => p.position !== 'L').slice(0, 12));
    const liberos = teams.map((t) => t.players.filter((p) => p.position === 'L').slice(0, 2));
    const cells = (lists, i) =>
      lists.flatMap((list, k) => {
        const p = list[i];
        const cap = p && teams[k].captainId === p.id ? ' (C)' : '';
        return [h('td', { class: 'sheet-num tabular' }, p ? String(p.number) : ''), h('td', {}, p ? `${p.name}${cap}` : '')];
      });
    const rows = [
      h('tr', {}, ...teams.map((t) => h('th', { colspan: 2, class: 'sheet-team' }, t.name))),
      h('tr', {}, ...['#', 'Name', '#', 'Player name'].map((l) => h('th', { class: 'sheet-sub' }, l))),
      ...Array.from({ length: 12 }, (_, i) => h('tr', { class: 'sheet-player' }, ...cells(field, i))),
      h('tr', {}, h('th', { colspan: 4, class: 'sheet-sub' }, 'Liberos')),
      ...Array.from({ length: 2 }, (_, i) => h('tr', { class: 'sheet-libero' }, ...cells(liberos, i))),
      h('tr', {}, ...teams.map(() => h('td', { colspan: 2, class: 'sheet-sign' }, h('span', { class: 'text-xs text-muted' }, 'Captain or coach signature')))),
    ];
    return h(
      'aside',
      { class: 'sheet-side', 'aria-label': 'Team rosters' },
      h('table', { class: 'sheet-roster' }, h('colgroup', {}, h('col', { class: 'sheet-col-num' }), h('col', {}), h('col', { class: 'sheet-col-num' }), h('col', {})), h('tbody', {}, ...rows)),
    );
  }

  /** The strip across the top: organizer (spanning both rows), then labels and values. */
  #recap() {
    const { match, tournament } = this;
    const { state, details } = match;
    const first = state.sets[0]?.startedAt ?? null;
    const end = state.status === 'finished' ? state.clock.endedAt : null;
    const organizer = details.organizer || tournament?.organizer || '';
    const logo = details.organizerLogo || tournament?.organizerLogo || '';
    const fields = [
      ['Tournament', tournament?.name || ''],
      ['Venue', details.venue || tournament?.venue || ''],
      ['Match type', details.matchType],
      ['Match no.', details.matchNumber],
      ['Court', details.court],
      ['Date', details.date ? new Date(details.date).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : ''],
      ['Starting time', clockTime(first)],
      ['Ending time', clockTime(end)],
    ];
    return h(
      'table',
      { class: 'sheet-recap', 'aria-label': 'Match recap' },
      h(
        'tbody',
        {},
        h(
          'tr',
          {},
          h('td', { class: 'sheet-org', rowspan: 2 }, logo ? h('img', { class: 'sheet-logo', src: logo, alt: '' }) : null, h('span', { class: 'block bold' }, organizer)),
          ...fields.map(([label]) => h('th', {}, label)),
        ),
        h('tr', {}, ...fields.map(([, value]) => h('td', {}, value || '–'))),
      ),
    );
  }

  #name(side) {
    return this.match.team(side).name;
  }

  #line(label, value) {
    return h(
      'div',
      { class: 'flex items-center justify-between gap-3 py-1 border-b' },
      h('span', { class: 'text-sm text-muted' }, label),
      h('span', { class: 'text-sm bold text-right' }, value),
    );
  }

  /** Teams, rules, date, venue, referee, and the result so far. */
  #header() {
    const { match } = this;
    const { state, details, config } = match;
    const result =
      state.status === 'finished'
        ? `${this.#name(state.winner)} won ${state.setsWon[state.winner]}–${state.setsWon[SIDES.find((s) => s !== state.winner)]}`
        : state.status === 'awaiting_end'
          ? 'Decided, waiting for the scorer to confirm'
          : state.current
            ? `In progress · sets ${state.setsWon.home}–${state.setsWon.away}`
          : 'Not started';
    return h(
      'section',
      { class: 'flex col' },
      h('h3', { class: 'text-sm upper text-muted bold pb-1' }, 'Match'),
      this.#line('Teams', `${this.#name('home')} vs ${this.#name('away')}`),
      this.#line('Rules', config.name),
      details.dateLabel ? this.#line('When', details.dateLabel) : null,
      details.refereeLabel ? this.#line('Referee', details.refereeLabel) : null,
      this.#line('Result', result),
    );
  }

  /** One row per set: points, time, duration; and the totals. */
  #summary() {
    const { state } = this.match;
    if (!state.sets.length) return null;
    const total = state.totalPoints();
    const cell = (text, extra = '') => h('td', { class: extra }, text);
    return h(
      'section',
      { class: 'flex col gap-2 overflow-auto' },
      h('h3', { class: 'text-sm upper text-muted bold' }, 'Sets'),
      h(
        'table',
        { class: 'table text-sm tabular' },
        h('thead', {}, h('tr', {}, ...['Set', this.#name('home'), this.#name('away'), 'Time'].map((label) => h('th', {}, label)))),
        h(
          'tbody',
          {},
          state.sets.map((set) => {
            const recap = state.setRecap(set.number);
            const minutes = recap.durationMs == null ? '' : ` · ${Math.max(1, Math.round(recap.durationMs / 60000))} min`;
            return h(
              'tr',
              {},
              cell(String(set.number)),
              cell(String(set.score.home), set.winner === 'home' ? 'bold' : ''),
              cell(String(set.score.away), set.winner === 'away' ? 'bold' : ''),
              cell(`${clockTime(set.startedAt) || '–'}–${clockTime(set.endedAt) || '…'}${minutes}`),
            );
          }),
          h('tr', { class: 'is-leader' }, cell('Total'), cell(String(total.home)), cell(String(total.away)), cell('')),
        ),
      ),
    );
  }

  /** The notes kept on the match, in the order they were made. */
  #notes() {
    const notes = this.match.state.log.filter((e) => e.type === 'note');
    if (!notes.length) return null;
    return h(
      'section',
      { class: 'flex col', 'aria-label': 'Match notes' },
      h('h3', { class: 'text-sm upper text-muted bold pb-1' }, 'Notes'),
      notes.map((e) =>
        h(
          'div',
          { class: 'flex items-start gap-3 py-1 border-b text-sm' },
          h('span', { class: 'text-xs text-muted shrink-0 tabular' }, [e.set ? `Set ${e.set}` : '', clockTime(e.t)].filter(Boolean).join(' · ')),
          h('span', { class: 'grow' }, e.text),
        ),
      ),
    );
  }

  /** One box per set the rules allow (a blank one for each set not played), two to a line; an odd last one is centred. */
  #sets() {
    const { state, config } = this.match;
    const count = Math.max(config.bestOf ?? 0, state.sets.length);
    const boxes = Array.from({ length: count }, (_, i) => {
      const set = state.sets.find((x) => x.number === i + 1);
      const last = count % 2 === 1 && i === count - 1;
      return set ? this.#set(set, last) : this.#blank(i + 1, last);
    });
    return h('div', { class: 'sheet-sets' }, ...boxes);
  }

  /** An empty box for a set that has not been played. */
  #blank(number, last = false) {
    return h(
      'section',
      { class: cx('flex col gap-3 card sheet-blank', last && 'sheet-set-last'), 'aria-label': `Set ${number}` },
      h('h3', { class: 'bold' }, `Set ${number}`),
      h('span', { class: 'text-xs text-muted' }, 'Not played'),
    );
  }

  #set(set, last = false) {
    const { match } = this;
    const { state, config } = match;
    const entries = state.log.filter((e) => e.set === set.number);
    const status = set.winner ? `${this.#name(set.winner)} won` : state.decided?.set === set.number ? 'Decided, to be confirmed' : 'In progress';
    return h(
      'section',
      { class: cx('flex col gap-3 card', last && 'sheet-set-last'), 'aria-label': `Set ${set.number}` },
      h(
        'div',
        { class: 'flex items-center justify-between gap-2' },
        h('h3', { class: 'bold' }, `Set ${set.number}`),
        h('span', { class: 'text-sm tabular bold' }, `${set.score.home}–${set.score.away}`),
      ),
      h('span', { class: 'text-xs tabular' }, `Start ${clockTime(set.startedAt) || '–'} · End ${clockTime(set.endedAt) || '–'}`),
      h('span', { class: 'text-xs text-muted' }, `${status} · first serve ${this.#name(set.firstServer)} · ${this.#name(set.left)} on the left at the start`),
      h(
        'div',
        { class: 'sheet-teams' },
        ...[set.left, SIDES.find((side) => side !== set.left)].map((side) => this.#team(set, side, entries, config.targetFor(set.number))),
      ),
    );
  }

  /** A team's start lineup, its point run, its timeouts and its substitutions in this set. */
  #team(set, side, entries, target) {
    const team = this.match.team(side);
    const scored = entries.filter((e) => e.type === 'point' && e.side === side);
    const cells = Math.max(set.score[side], set.winner ? set.score[side] : target);
    const run = Array.from({ length: cells }, (_, i) => {
      const point = scored[i];
      return h(
        'span',
        {
          class: cx('pt tabular', point ? 'pt-on' : 'pt-off'),
          title: point ? `${point.score} at ${clockTime(point.t) || '–'}` : null,
        },
        String(i + 1),
      );
    });
    const timeouts = entries.filter((e) => e.type === 'timeout' && e.side === side);
    const subs = entries.filter((e) => e.type === 'sub' && e.side === side);
    return h(
      'div',
      { class: `side-${side} flex col gap-2 border-t pt-2`, 'aria-label': `${team.name} in set ${set.number}` },
      h('span', { class: 'text-sm bold text-side' }, team.name),
      h(
        'div',
        { class: 'grid cols-6 gap-1 text-center', 'aria-label': 'Starting lineup' },
        set.startLineups[side].map((id, i) =>
          h(
            'span',
            { class: 'flex col text-xs' },
            h('span', { class: 'text-muted' }, ROMAN[i]),
            h('span', { class: 'bold tabular text-sm' }, String(team.player(id)?.number ?? '?')),
          ),
        ),
      ),
      h('div', { class: 'flex wrap gap-1', 'aria-label': 'Points' }, ...run),
      timeouts.length
        ? h('span', { class: 'text-xs' }, h('span', { class: 'text-muted' }, 'Timeouts '), timeouts.map((e) => `at ${e.score}`).join(' · '))
        : null,
      subs.length
        ? h(
            'div',
            { class: 'flex col gap-1' },
            subs.map((e) => h('span', { class: 'text-xs' }, h('span', { class: 'tabular text-muted' }, `${e.score} `), e.text.replace(`${team.name}: `, ''))),
          )
        : null,
    );
  }
}
