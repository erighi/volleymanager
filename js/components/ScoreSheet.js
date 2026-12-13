import { Component } from '../core/Component.js';
import { cx, h } from '../core/dom.js';
import { clockTime } from '../core/time.js';
import { EARLY_REASONS, GHOST_ID, SIDES, otherSide } from '../models/constants.js';
import { withGhost } from '../models/rotation.js';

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
  constructor(match, tournament = null, { only = null, highlight = null } = {}) {
    super();
    this.match = match;
    this.tournament = tournament;
    this.only = only; // 'side': just the rosters, totals and signatures column
    this.highlight = highlight; // the signature box to point at: 'roster-home', 'roster-away' or 'match-<signer>'
  }

  render() {
    const { match } = this;
    if (this.only === 'side') return h('div', { class: 'sheet-excerpt', 'aria-label': 'Scoresheet, rosters and signatures' }, this.#rosters());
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

  /**
   * The totals of each set, filled in when the set is confirmed: for the home team, substitutions, timeouts and points,
   * then the set number, then the same three for the away team. A line for every set the rules allow.
   */
  #setStats() {
    const { state, config } = this.match;
    const count = Math.max(config.bestOf ?? 0, state.sets.length);
    const labels = ['Subs', 'TO', 'Points', 'Set', 'Points', 'TO', 'Subs'];
    const rows = Array.from({ length: count }, (_, i) => {
      const set = state.sets.find((x) => x.number === i + 1);
      const done = set?.winner ? set : null;
      const value = (side, key) => (done ? String(key === 'points' ? done.score[side] : done[key][side]) : '');
      return h(
        'tr',
        {},
        h('td', { class: 'tabular text-center' }, value('home', 'subs')),
        h('td', { class: 'tabular text-center' }, value('home', 'timeouts')),
        h('td', { class: 'tabular text-center bold' }, value('home', 'points')),
        h('th', { class: 'sheet-sub' }, `Set ${i + 1}`),
        h('td', { class: 'tabular text-center bold' }, value('away', 'points')),
        h('td', { class: 'tabular text-center' }, value('away', 'timeouts')),
        h('td', { class: 'tabular text-center' }, value('away', 'subs')),
      );
    });
    return h(
      'table',
      { class: 'sheet-setstats', 'aria-label': 'Set totals' },
      h('thead', {}, h('tr', {}, ...labels.map((label) => h('th', { class: 'sheet-sub' }, label)))),
      h('tbody', {}, ...rows),
    );
  }

  /** An empty box to write the remarks of the match in. */
  #remarks() {
    return h(
      'table',
      { class: 'sheet-setstats sheet-remarks', 'aria-label': 'Remarks' },
      h(
        'tbody',
        {},
        h('tr', {}, h('th', { class: 'sheet-sub' }, 'REMARKS')),
        h(
          'tr',
          {},
          h(
            'td',
            { class: 'sheet-remarks-box' },
            this.match.state.remarks().map((e) => h('div', { class: 'sheet-remark' }, e.set ? `Set ${e.set}: ${e.text}` : e.text)),
          ),
        ),
      ),
    );
  }

  /** The boxes to sign after the match: a captain for each team, then the two referees and the scorer. */
  #signatures() {
    const signed = this.match.state.matchSignatures;
    const box = (label, span, key) =>
      h('td', { colspan: span, class: cx('sheet-signbox', this.highlight === `match-${key}` && 'sheet-highlight') } , h('span', { class: 'sheet-watermark' }, label), signed[key] ? h('img', { class: 'sheet-signature', src: signed[key], alt: `${label} signature` }) : null);
    return h(
      'table',
      { class: 'sheet-setstats sheet-signatures', 'aria-label': 'Signatures after match' },
      h(
        'tbody',
        {},
        h('tr', {}, h('th', { colspan: 6, class: 'sheet-sub' }, 'SIGNATURES AFTER MATCH')),
        h('tr', {}, box('Captain', 3, 'captainHome'), box('Captain', 3, 'captainAway')),
        h('tr', {}, box('1st Referee', 2, 'referee1'), box('2nd Referee', 2, 'referee2'), box('Scorer', 2, 'scorer')),
      ),
    );
  }

  /** Both rosters on one 4-column, 18-row table, with the signature boxes at the bottom. */
  /** The picture the coach or captain signed the roster with, if they have. */
  #rosterSignature(side, name) {
    const png = this.match.state.rosterSignatures[side];
    return png ? h('img', { class: 'sheet-signature', src: png, alt: `${name} roster signature` }) : null;
  }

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
      h('tr', {}, ...teams.map((t, i) => h('td', { colspan: 2, class: cx('sheet-sign', this.highlight === `roster-${SIDES[i]}` && 'sheet-highlight') }, h('span', { class: 'text-xs text-muted' }, 'Captain or coach signature'), this.#rosterSignature(SIDES[i], t.name)))),
    ];
    return h(
      'aside',
      { class: 'sheet-side', 'aria-label': 'Team rosters' },
      h('table', { class: 'sheet-roster' }, h('colgroup', {}, h('col', { class: 'sheet-col-num' }), h('col', {}), h('col', { class: 'sheet-col-num' }), h('col', {})), h('tbody', {}, ...rows)),
      this.#setStats(),
      this.#signatures(),
      this.#remarks(),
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
    // two lines of four boxes, each with its small label on top of its value, the organizer spanning both lines
    const box = ([label, value]) => h('td', { class: 'sheet-field' }, h('span', { class: 'sheet-field-label' }, label), h('span', { class: 'sheet-field-value' }, value || '–'));
    return h(
      'table',
      { class: 'sheet-recap', 'aria-label': 'Match recap' },
      h(
        'tbody',
        {},
        h(
          'tr',
          {},
          h(
            'td',
            { class: 'sheet-org', rowspan: 2 },
            logo ? h('img', { class: 'sheet-logo', src: logo, alt: '' }) : null,
            organizer ? h('span', { class: 'block bold' }, organizer) : h('span', { class: 'sheet-field-label' }, 'Organiser'),
          ),
          ...fields.slice(0, 4).map(box),
        ),
        h('tr', {}, ...fields.slice(4).map(box)),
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
      return this.#set(set ?? this.#unplayed(i + 1), last);
    });
    return h('div', { class: 'sheet-sets' }, ...boxes);
  }

  /** A set not played yet, as a set with nothing in it: the same boxes and tables, all empty. */
  #unplayed(number) {
    const none = () => Array(6).fill(null);
    return {
      number,
      blank: true, // not started: no team names yet, they are filled in when the set starts
      startedAt: null,
      endedAt: null,
      winner: null,
      left: 'home',
      firstServer: null,
      score: { home: 0, away: 0 },
      startLineups: { home: none(), away: none() },
      timeouts: { home: 0, away: 0 },
      subs: { home: 0, away: 0 },
    };
  }

  #set(set, last = false) {
    const { match } = this;
    const { state, config } = match;
    const entries = state.log.filter((e) => e.set === set.number);
    const second = SIDES.find((side) => side !== set.left);
    // the tie-break set has three team boxes: the team that starts on the left up to the change of sides at 8 points
    // (8 points only), then the other team and that same team again, with their full tables
    const deciding = config.isDecidingSet(set.number);
    const parts = deciding
      ? [
          [set.left, 'before'],
          [second, 'full'],
          [set.left, 'full'],
        ]
      : [
          [set.left, 'full'],
          [second, 'full'],
        ];
    return h(
      'section',
      { class: cx('flex col gap-3 card', deciding ? 'sheet-set-wide' : last && 'sheet-set-last'), 'aria-label': `Set ${set.number}` },
      h('h3', { class: 'bold text-center' }, `Set ${set.number}`),
      h(
        'div',
        { class: 'flex items-center justify-between gap-2 text-sm tabular' },
        h('span', {}, `Start ${clockTime(set.startedAt) || '–'}`),
        h('span', {}, `End ${clockTime(set.endedAt) || '–'}`),
      ),
      set.early
        ? h('span', { class: 'text-xs text-center bold', 'aria-label': 'Ended early' }, `Ended early: ${EARLY_REASONS[set.early.reason]}${set.early.note ? ` (${set.early.note})` : ''}`)
        : null,
      h(
        'div',
        { class: cx('sheet-teams', deciding && 'sheet-teams-3') },
        ...parts.map(([side, part], index) => this.#team(set, side, entries, part, deciding && index === 2)),
      ),
    );
  }

  /** A team's start lineup, its point run, its timeouts and its substitutions in this set. */
  /**
   * The serve turns of one team in a set, by starting position (0 = I ... 5 = VI) and box (0 = box 1 ... 5 = box 6):
   * a Map position -> Map box -> { score } where score is null while the player is serving (a dot) and the team's
   * score once the team lost the rally (side out); `crossed` marks the box the team never serves from.
   * The team serving first starts with position I, box 1. The other team's first turn is position II, box 1,
   * so its position I box 1 is crossed out, and its serve order carries on II ... VI, then I in box 2.
   */
  #serves(set, side, entries) {
    const result = new Map(Array.from({ length: 6 }, (_, i) => [i, new Map()]));
    if (!set.firstServer) return result; // not played yet
    const offset = set.firstServer === side ? 0 : 1;
    // Who is in each position, as the starting position (box row) they began in; -1 is the ghost (5 player rule).
    // Followed through every rotation, so that a player leaving in the middle of the set keeps the right boxes.
    let order = set.startLineups[side].map((id, i) => (id === GHOST_ID ? -1 : i));
    const startOf = new Map(set.startLineups[side].map((id, i) => [id, i])); // player -> starting position (a substitute takes over the box)
    const served = Array(6).fill(0);
    if (offset) {
      result.get(0).set(0, { crossed: true });
      served[0] = 1;
    }
    const begin = () => {
      const who = order[0];
      if (who < 0) return null; // the ghost cannot serve: its turn is lost, no box
      const box = served[who];
      served[who] += 1;
      if (box > 5) return null;
      const entry = { score: null };
      result.get(who).set(box, entry);
      return entry;
    };
    const gains = () => {
      order = [...order.slice(1), order[0]]; // rotation: position 2 to 1, 1 to 6
      return begin();
    };
    let serving = set.firstServer;
    let open = serving === side ? begin() : null;
    for (const e of entries) {
      if (e.type === 'sub' || e.type === 'fivePlayers') {
        const event = this.match.events.find((x) => x.id === e.id);
        if (e.type === 'sub') {
          if (e.side === side && startOf.has(event?.outId)) startOf.set(event.inId, startOf.get(event.outId));
        } else if (e.side === side && startOf.has(event?.outId)) {
          // the leaver goes, the ghost takes position 6 and the players shuffle clockwise (see withGhost)
          const gone = startOf.get(event.outId);
          order = withGhost(order, gone, -1);
        }
        continue;
      }
      if (e.type === 'ghostServe') {
        // the ghost is in position 1: that team's turn is over without a score, and the other team rotates and serves
        serving = otherSide(e.side);
        open = serving === side ? gains() : null;
        continue;
      }
      if (e.type !== 'point' || e.side === serving) continue;
      // the receiving team won the rally: the serving team's turn is over and the other team starts one
      if (serving === side && open) open.score = this.#scoreFor(side, e)[0];
      serving = e.side;
      open = serving === side ? gains() : null;
    }
    // the set was won on the court: the serving team's last turn ends with its final score
    if (set.winner && !set.early && serving === side && open) open.score = set.score[side];
    return result;
  }

  /** Six boxes in two columns (1 3 5 on the left, 2 4 6 on the right), each with its number as a watermark in the top left corner and, bottom left, a dot while that turn of service is going on, or the score when it ended. */
  #numbered(boxes = new Map()) {
    return h(
      'span',
      { class: 'sheet-numbered', 'aria-label': 'Numbered boxes' },
      [1, 2, 3, 4, 5, 6].map((n) => {
        const box = boxes.get(n - 1);
        return h(
          'span',
          { class: cx('sheet-numbered-cell tabular', box?.crossed && 'sheet-crossed') },
          h('span', { class: 'sheet-watermark' }, String(n)),
          box && !box.crossed ? (box.score == null ? h('span', { class: 'sheet-serve-dot', 'aria-label': 'Serving' }) : h('span', { class: 'sheet-served' }, String(box.score))) : null,
        );
      }),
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
   * Tie-break, third box: this team's own score when the teams changed sides (8-6 for this team: 8; 3-8: 3). Empty until
   * the change of sides has happened.
   */
  #swapScore(set, side) {
    const score = set.swapScore?.[side];
    return h('span', { class: 'sheet-swap tabular bold', 'aria-label': 'Score at the change of sides', title: 'Score at the change of sides' }, score === undefined || score === null ? '' : String(score));
  }

  /** S and R, one above the other: S is ticked for the team that served first in the set, R for the one that received. */
  #service(set, side) {
    const serving = set.firstServer === side;
    const radio = (letter, checked) =>
      h(
        'label',
        { class: 'flex items-center gap-1 text-xs bold' },
        // read-only: a click changes nothing, the sheet follows the record
        h('input', { type: 'radio', name: `service-${set.number}-${side}`, value: letter, checked, 'aria-label': letter === 'S' ? 'Serving' : 'Receiving', onClick: (e) => e.preventDefault() }),
        letter,
      );
    return h('span', { class: 'sheet-service flex col', 'aria-label': 'Service at the start of the set' }, radio('S', serving), radio('R', Boolean(set.firstServer) && !serving));
  }

  /**
   * The points column: 1 to the set's target (and beyond when the set goes on) in columns of eight, each number
   * crossed out as soon as the point has been awarded.
   */
  #points(set, side, part = 'full') {
    const { config } = this.match;
    // 1 to a little over what wins the set, in columns of eight; before the change of sides in the tie-break, 8 only
    const count = part === 'before' ? 8 : Math.ceil(Math.max(config.targetFor(set.number) ?? 0, set.score[side]) / 8) * 8;
    const scored = Math.min(set.score[side], count);
    return h(
      'span',
      { class: 'sheet-points', 'aria-label': 'Points column' },
      h(
        'span',
        { class: 'sheet-points-grid tabular', style: `grid-template-columns: repeat(${count / 8}, minmax(0, 1fr))` },
        Array.from({ length: count }, (_, i) =>
          h('span', { class: cx('sheet-point', i + 1 <= scored && 'sheet-slash', i + 1 >= 21 && 'sheet-point-high') }, h('span', {}, String(i + 1))),
        ),
      ),
      h('span', { class: 'sheet-points-title' }, 'POINTS'),
    );
  }

  /** The box under a starting player's number: the number of the player who came in for him. */
  #substitute(number) {
    return h('span', { class: 'sheet-in', 'aria-label': 'Substitute' }, number == null ? null : h('span', { class: 'tabular' }, String(number)));
  }

  /**
   * For each starting position, the score at each substitution made in that box
   * (the player coming in, then the pair swapping back): [[mine, theirs], ...], two at most.
   */
  #subScores(set, side, subs) {
    const marks = Array.from({ length: 6 }, () => []);
    const ins = Array(6).fill(null); // who first replaced the starter of each position
    const box = new Map(set.startLineups[side].map((id, i) => [id, i]));
    for (const entry of subs) {
      const event = this.match.events.find((e) => e.id === entry.id);
      const i = box.get(event?.outId);
      if (i == null) continue;
      box.set(event.inId, i);
      ins[i] ??= event.inId;
      marks[i].push(this.#scoreFor(side, entry));
    }
    return { marks, ins };
  }

  /** `swapBox`: the third box of the tie-break, which carries the team's score at the change of sides. */
  #team(set, side, entries, part = 'full', swapBox = false) {
    const team = this.match.team(side);
    const name = set.blank ? '' : team.name; // a set that has not started has no team names
    const timeouts = entries.filter((e) => e.type === 'timeout' && e.side === side);
    const subs = entries.filter((e) => e.type === 'sub' && e.side === side);
    const { marks, ins } = this.#subScores(set, side, subs);
    const serves = this.#serves(set, side, entries);
    return h(
      'div',
      { class: `side-${side} flex col gap-2 border-t pt-2`, 'aria-label': set.blank ? `Team box in set ${set.number}` : part === 'before' ? `${team.name} before the change of sides in set ${set.number}` : `${team.name} in set ${set.number}` },
      h(
        'div',
        { class: 'flex items-center justify-between gap-2' },
        h('span', { class: 'text-sm bold text-side' }, name),
        h(
          'span',
          { class: 'flex items-center gap-2' },
          swapBox ? this.#swapScore(set, side) : null,
          this.#service(set, side),
        ),
      ),
      h(
        'div',
        { class: 'sheet-lineup grid gap-1 text-center', 'aria-label': 'Starting lineup' },
        set.startLineups[side].flatMap((id, i) => {
          const position = h(
            'span',
            { class: 'flex col text-xs' },
            h('span', { class: 'text-muted' }, ROMAN[i]),
            h('span', { class: 'bold tabular text-sm' }, id ? String(team.player(id)?.number ?? '?') : ''),
            this.#substitute(ins[i] ? team.player(ins[i])?.number : null),
            h('span', { class: 'sheet-subs', 'aria-label': 'Substitution scores' }, [0, 1].map((n) => this.#subCell(marks[i][n]))),
            this.#numbered(serves.get(i)),
          );
          // the timeouts sit in their own column, just right of the VI player's substitution boxes
          if (i < 5) return [position];
          const timeoutBoxes = h(
            'div',
            { class: 'sheet-right flex col text-xs', 'aria-label': 'Timeouts' },
            // the points take all the room above the timeouts, which stay level with the lowest rows of the serve boxes
            this.#points(set, side, part),
            h(
              'span',
              { class: 'sheet-timeouts' },
              h('span', { class: 'sheet-to-label text-muted', title: 'Timeouts' }, 'T'),
              [0, 1].map((n) => this.#subCell(this.#scoreFor(side, timeouts[n]))),
            ),
          );
          return [position, timeoutBoxes];
        }),
      ),
    );
  }
}
