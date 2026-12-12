import { h } from '../core/dom.js';
import { View } from '../core/View.js';
import { CourtPlan } from '../models/CourtPlan.js';
import { ROLES } from '../roles/Role.js';

/** A court QR code is for everyone: this page asks who is scanning (scorer or coach), then opens that role's court page. */
export class CourtChooseView extends View {
  constructor(ctx, params) {
    super(ctx, params);
    this.plan = CourtPlan.decode(params.data);
  }

  get title() {
    return this.plan ? `Court ${this.plan.court} · ${this.plan.name}` : 'Court';
  }

  render() {
    const { plan } = this;
    if (!plan) {
      return h('main', { class: 'flex col gap-4 p-4 items-center text-center' }, h('h1', {}, 'This court link is not valid'), h('p', { class: 'text-muted' }, 'Scan the QR code on the court again, or ask the organiser for a new one.'), h('a', { class: 'btn btn-primary', href: '#/' }, 'Home'));
    }
    return h(
      'main',
      { class: 'flex col gap-4 p-4 mx-auto w-full max-w-lg text-center' },
      h('span', { class: 'text-sm text-muted' }, [plan.name, plan.venue].filter(Boolean).join(' · ')),
      h('h1', { class: 'qr-court' }, `Court ${plan.court}`),
      h('p', { class: 'text-muted' }, `${plan.matches.length} match${plan.matches.length === 1 ? '' : 'es'} on this court. Open it as:`),
      ROLES.map((role) => h('a', { class: `btn btn-lg side-${role.id}`, href: `#/${role.id}/court/${this.params.data}` }, role.label)),
    );
  }
}
