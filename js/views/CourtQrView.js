import { QrImage } from '../components/QrImage.js';
import { h } from '../core/dom.js';
import { View } from '../core/View.js';
import { CourtPlan } from '../models/CourtPlan.js';
import { MatchDetails } from '../models/MatchDetails.js';

/** One printable page per court: its QR code (a link to the court's match list) and the matches. */
export class CourtQrView extends View {
  constructor(ctx, params) {
    super(ctx, params);
    this.tournament = ctx.tournaments.get(params.id);
  }

  get title() {
    return `Court QR codes · ${this.tournament?.name ?? 'Tournament'}`;
  }

  get base() {
    return `${window.location.origin}${window.location.pathname}`;
  }

  render() {
    const { role, tournament: t } = this;
    if (!t) return h('main', { class: 'flex col gap-4 p-4 items-center' }, h('h1', {}, 'Tournament not found'), h('a', { class: 'btn btn-primary', href: role.href() }, 'Home'));
    const courts = t.courts();
    return h(
      'div',
      { class: 'flex col' },
      h(
        'header',
        { class: `side-${role.id} no-print bg-surface border-b flex items-center gap-3 px-3 py-2` },
        h('a', { class: 'btn btn-ghost btn-back', href: role.href('tournament', t.id), 'aria-label': 'Back to the tournament' }, '←'),
        h('span', { class: 'grow truncate bold text-sm' }, `Court QR codes · ${t.name}`),
        courts.length ? h('button', { class: 'btn btn-primary btn-sm', type: 'button', onClick: () => window.print() }, 'Print') : null,
      ),
      courts.length
        ? h(
            'main',
            { class: 'flex col gap-4 p-4 mx-auto w-full max-w-lg' },
            h('p', { class: 'no-print text-sm text-muted' }, 'Print one page per court and put it on the scorer\'s table. Scorers and coaches scan it with the phone camera to get that court\'s matches.'),
            courts.map((court) => this.#page(CourtPlan.forCourt(t, court))),
          )
        : h(
            'main',
            { class: 'flex col gap-3 p-4 mx-auto w-full max-w-lg' },
            h('p', { role: 'status' }, 'No match has a court yet.'),
            h('p', { class: 'text-sm text-muted' }, 'On the tournament page, tap "Edit date and court" on a match and enter its court. Each court then gets its own QR code.'),
          ),
    );
  }

  #page(plan) {
    const qr = plan.qr(this.base);
    return h(
      'section',
      { class: 'qr-page card p-4 flex col items-center gap-3 text-center', 'aria-label': `Court ${plan.court}` },
      h('span', { class: 'text-sm text-muted' }, [plan.name, plan.venue].filter(Boolean).join(' · ')),
      h('h2', { class: 'qr-court' }, `Court ${plan.court}`),
      qr ? new QrImage(qr, `QR code for court ${plan.court}`, { class: 'qr-image' }).render() : h('p', { class: 'bold', role: 'alert' }, 'Too many matches for one QR code. Split them over more courts.'),
      h('p', { class: 'text-sm' }, 'Scorers and coaches: scan to see the matches on this court.'),
      h(
        'ol',
        { class: 'qr-matches text-sm' },
        plan.matches.map((m) => {
          const when = new MatchDetails({ date: m.date }).dateLabel;
          return h('li', {}, h('span', { class: 'text-muted' }, `${m.number}${when ? ` · ${when}` : ''}  `), h('span', { class: 'bold' }, `${m.home} vs ${m.away}`));
        }),
      ),
    );
  }
}
