import { cx, h } from '../core/dom.js';
import { Router } from '../core/Router.js';
import { View } from '../core/View.js';
import { CourtPlan } from '../models/CourtPlan.js';
import { MatchDetails } from '../models/MatchDetails.js';

/**
 * Where a court's QR code lands: the list of matches played on that court, each with a button
 * to start it (or to carry on scoring if this device already started it). Scorer only.
 */
export class CourtView extends View {
  constructor(ctx, params) {
    super(ctx, params);
    this.plan = CourtPlan.decode(params.data);
    this.own(this.matches.on('change', () => this.refresh()));
  }

  get title() {
    return this.plan ? `Court ${this.plan.court} · ${this.plan.name}` : 'Court';
  }

  render() {
    const { role, plan } = this;
    if (!plan) {
      return h(
        'main',
        { class: 'flex col gap-4 p-4 items-center text-center' },
        h('h1', {}, 'This court link is not valid'),
        h('p', { class: 'text-muted' }, 'Scan the QR code on the court again, or ask the organiser for a new one.'),
        h('a', { class: 'btn btn-primary', href: role.href() }, 'Home'),
      );
    }
    const started = new Map(this.matches.all().filter((m) => m.fixtureId).map((m) => [m.fixtureId, m]));
    return h(
      'main',
      { class: 'flex col gap-4 p-4 mx-auto w-full max-w-lg' },
      h(
        'header',
        { class: 'flex items-center gap-2' },
        h('a', { class: 'btn btn-ghost btn-back', href: role.href(), 'aria-label': 'Back' }, '←'),
        h('div', { class: 'flex col grow truncate' }, h('h1', { class: 'bold truncate' }, `Court ${plan.court}`), h('span', { class: 'text-sm text-muted truncate' }, [plan.name, plan.venue].filter(Boolean).join(' · '))),
      ),
      h('h2', { class: 'text-sm upper text-muted bold' }, `Matches on this court (${plan.matches.length})`),
      plan.matches.map((entry) => this.#entry(entry, started.get(entry.fixtureId))),
    );
  }

  #entry(entry, match) {
    const when = new MatchDetails({ date: entry.date }).dateLabel;
    const state = match?.state;
    return h(
      'div',
      { class: 'card p-3 flex items-center gap-3', 'aria-label': `Match ${entry.number}` },
      h(
        'div',
        { class: 'flex col grow gap-1 truncate' },
        h('span', { class: 'text-xs text-muted' }, `Match ${entry.number}${when ? ` · ${when}` : ''}`),
        h('span', { class: 'truncate text-sm' }, h('span', { class: 'bold' }, entry.home), ' vs ', h('span', { class: 'bold' }, entry.away)),
      ),
      match
        ? h(
            'a',
            { class: 'btn btn-sm', href: this.role.href('match', match.id) },
            h('span', { class: cx('chip tabular', state.status === 'finished' ? 'chip-done' : 'chip-live') }, `${state.setsWon.home}–${state.setsWon.away}`),
            this.role.id === 'coach' ? ' Scout' : ' Score',
          )
        : h('button', { class: 'btn btn-primary btn-sm', onClick: () => this.#start(entry) }, this.role.id === 'coach' ? 'Scout' : 'Start'),
    );
  }

  #start(entry) {
    const match = this.plan.createMatch(entry, this.role.id);
    this.matches.create(match);
    Router.go(this.role.path('match', match.id));
  }
}
