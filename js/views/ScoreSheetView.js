import { h } from '../core/dom.js';
import { View } from '../core/View.js';
import { SCORER } from '../roles/Role.js';
import { ScoreSheet } from '../components/ScoreSheet.js';

/**
 * The official scoresheet as a page of its own: landscape, read-only, with a Print button
 * (A3 landscape). It is always the scorer's official record, whichever role opens it, and it
 * follows that record, so it stays current if the match is open elsewhere.
 */
export class ScoreSheetView extends View {
  constructor(ctx, params) {
    super(ctx, params);
    this.own(this.matches.on('change', () => this.refresh()));
  }

  /** The official record is the scorer's. */
  get matches() {
    return this.ctx.matches.forRole(SCORER);
  }

  get match() {
    return this.matches.get(this.params.id);
  }

  get title() {
    const match = this.match;
    return match ? `Scoresheet · ${match.title}` : 'Scoresheet';
  }

  render() {
    const { role } = this;
    const match = this.match;
    if (!match) {
      return h('main', { class: 'flex col gap-4 p-4 items-center text-center' }, h('h1', {}, 'Match not found'), h('a', { class: 'btn btn-primary', href: role.href() }, 'Home'));
    }
    return h(
      'div',
      { class: 'flex col' },
      h(
        'header',
        { class: `side-${role.id} no-print bg-surface border-b flex items-center gap-3 px-3 py-2` },
        h('a', { class: 'btn btn-ghost btn-back', href: role.href('match', match.id), 'aria-label': 'Back to the match' }, '←'),
        h('span', { class: 'grow truncate bold text-sm' }, `Scoresheet · ${match.title}`),
        h('button', { class: 'btn btn-primary btn-sm', type: 'button', onClick: () => window.print() }, 'Print'),
      ),
      h('p', { class: 'no-print text-xs text-muted px-3 pt-2' }, 'Landscape sheet: turn your phone or scroll sideways. It prints on A3 landscape.'),
      match.events.length
        ? null
        : h('p', { class: 'no-print text-sm bold px-3 pt-2', role: 'status' }, 'The scorer has not recorded this match on this device, so there is nothing on the sheet yet.'),
      h('main', { class: 'sheet-wrap p-3' }, new ScoreSheet(match, match.tournamentId ? this.ctx.tournaments.get(match.tournamentId) : null).render()),
    );
  }
}
