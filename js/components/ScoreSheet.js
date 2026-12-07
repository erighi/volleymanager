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
    return h(
      'section',
      { class: cx('flex col gap-3 card', last && 'sheet-set-last'), 'aria-label': `Set ${set.number}` },
      h('h3', { class: 'bold text-center' }, `Set ${set.number}`),
      h(
        'div',
        { class: 'flex items-center justify-between gap-2 text-sm tabular' },
        h('span', {}, `Start ${clockTime(set.startedAt) || '–'}`),
        h('span', {}, `End ${clockTime(set.endedAt) || '–'}`),
      ),
      h(
        'div',
        { class: 'sheet-teams' },
        ...[set.left, SIDES.find((side) => side !== set.left)].map((side) => this.#team(set, side, entries, config.targetFor(set.number))),
      ),
    );
  }

  /** A team's start lineup, its point run, its timeouts and its substitutions in this set. */
  /** Six empty boxes in two columns (1 3 5 on the left, 2 4 6 on the right), each with its number as a watermark in the top left corner. */
  #numbered() {
    return h(
      'span',
      { class: 'sheet-numbered', 'aria-label': 'Numbered boxes' },
      [1, 2, 3, 4, 5, 6].map((n) => h('span', { class: 'sheet-numbered-cell' }, h('span', { class: 'sheet-watermark' }, String(n)))),
    );
  }

  /** The score of a log entry as [this team, the other team], or null without an entry. */
  #scoreFor(side, entry) {
    if (!entry) return null;
    const [home, away] = entry.score.split('–');
    return side === 'home' ? [home, away] : [away, home];
  }

  /** A box split in two around a colon: the requesting team's score on the left, the other team's on the right. */
  #subCell(score) {
    return h('span', { class: 'sheet-sub-cell tabular' }, h('span', { class: 'text-right' }, score?.[0] ?? ''), h('span', { class: 'text-center' }, ':'), h('span', { class: 'text-left' }, score?.[1] ?? ''));
  }

  /**
   * For each starting position, the score at each substitution made in that box
   * (the player coming in, then the pair swapping back): [[mine, theirs], ...], two at most.
   */
  #subScores(set, side, subs) {
    const marks = Array.from({ length: 6 }, () => []);
    const box = new Map(set.startLineups[side].map((id, i) => [id, i]));
    for (const entry of subs) {
      const event = this.match.events.find((e) => e.id === entry.id);
      const i = box.get(event?.outId);
      if (i == null) continue;
      box.set(event.inId, i);
      marks[i].push(this.#scoreFor(side, entry));
    }
    return marks;
  }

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
    const marks = this.#subScores(set, side, subs);
    return h(
      'div',
      { class: `side-${side} flex col gap-2 border-t pt-2`, 'aria-label': `${team.name} in set ${set.number}` },
      h('span', { class: 'text-sm bold text-side' }, team.name),
      h(
        'div',
        { class: 'grid cols-7 gap-1 text-center', 'aria-label': 'Starting lineup' },
        set.startLineups[side].flatMap((id, i) => {
          const position = h(
            'span',
            { class: 'flex col text-xs' },
            h('span', { class: 'text-muted' }, ROMAN[i]),
            h('span', { class: 'bold tabular text-sm' }, String(team.player(id)?.number ?? '?')),
            h('span', { class: 'sheet-subs', 'aria-label': 'Substitution scores' }, [0, 1].map((n) => this.#subCell(marks[i][n]))),
            this.#numbered(),
          );
          // the timeouts sit in their own column, just right of the VI player's substitution boxes
          if (i < 5) return [position];
          const timeoutBoxes = h(
            'div',
            { class: 'flex col text-xs', 'aria-label': 'Timeouts' },
            h('span', { class: 'text-muted', title: 'Timeouts' }, 'T/O'),
            h('span', { class: 'text-sm' }, '\u00a0'),
            h('span', { class: 'sheet-subs' }, [0, 1].map((n) => this.#subCell(this.#scoreFor(side, timeouts[n])))),
          );
          return [position, timeoutBoxes];
        }),
      ),
      h('div', { class: 'flex wrap gap-1', 'aria-label': 'Points' }, ...run),
    );
  }
}
