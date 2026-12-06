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
 * one column per set), so it reads the same on a wide screen and on a printed A4 landscape sheet.
 */
export class ScoreSheet extends Component {
  constructor(match) {
    super();
    this.match = match;
  }

  render() {
    const { match } = this;
    const { state } = match;
    return h(
      'div',
      { class: 'sheet flex col gap-4', 'aria-label': 'Scoresheet' },
      h('div', { class: 'sheet-top' }, this.#header(), this.#summary()),
      state.sets.length
        ? h('div', { class: 'sheet-sets' }, ...state.sets.map((set) => this.#set(set)))
        : h('p', { class: 'text-sm text-muted' }, 'No set has been played yet.'),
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
      details.venue ? this.#line('Venue', details.venue) : null,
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

  #set(set) {
    const { match } = this;
    const { state, config } = match;
    const entries = state.log.filter((e) => e.set === set.number);
    const status = set.winner ? `${this.#name(set.winner)} won` : 'In progress';
    return h(
      'section',
      { class: 'flex col gap-3 card', 'aria-label': `Set ${set.number}` },
      h(
        'div',
        { class: 'flex items-center justify-between gap-2' },
        h('h3', { class: 'bold' }, `Set ${set.number}`),
        h('span', { class: 'text-sm tabular bold' }, `${set.score.home}–${set.score.away}`),
      ),
      h('span', { class: 'text-xs text-muted' }, `${status} · first serve ${this.#name(set.firstServer)} · ${this.#name(set.left)} on the left at the start`),
      ...SIDES.map((side) => this.#team(set, side, entries, config.targetFor(set.number))),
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
