import { Component } from '../core/Component.js';
import { cx, h } from '../core/dom.js';

/**
 * The trail of the match so far: Toss › Lineup › Whistle › Set 1 › Lineup › Whistle › Set 2 ...
 * (a toss again before the deciding set) … End. It fills in as the match advances, so only
 * the phases reached are shown, and the last one is the current phase. A Scoresheet link can
 * sit at the end, apart from the steps.
 */
export class Breadcrumbs extends Component {
  /** `onOpen(item)` is called when a finished phase is tapped: it only views it, nothing is edited. */
  constructor(match, onOpen = null, { sheetHref = null } = {}) {
    super();
    this.match = match;
    this.onOpen = onOpen;
    this.sheetHref = sheetHref; // when set, a Scoresheet link ends the trail (the scorer's, always there)
  }

  render() {
    const trail = this.match.state.breadcrumbs();
    return h(
      'nav',
      { class: 'crumbs', 'aria-label': 'Breadcrumb' },
      h(
        'ol',
        { class: 'flex wrap items-center' },
        trail.map((item) =>
          h(
            'li',
            {
              class: cx('crumb', item.status === 'current' && 'crumb-current'),
              'aria-current': item.status === 'current' ? 'step' : null,
            },
            item.status === 'done' && this.onOpen
              ? h(
                  'button',
                  { class: 'crumb-link', type: 'button', 'aria-label': `View ${this.#name(item)}`, onClick: () => this.onOpen(item) },
                  item.label,
                )
              : item.label,
          ),
        ),
        this.sheetHref
          ? h('li', { class: 'crumb-sheet' }, h('a', { class: 'crumb-link', href: this.sheetHref, 'aria-label': 'Open scoresheet' }, 'Scoresheet'))
          : null,
      ),
    );
  }

  /** "Set 2 lineup": the label alone repeats (Toss, Lineup, Whistle), so say which set. */
  #name(item) {
    return item.set ? `${item.label.toLowerCase()} of set ${item.set}` : item.label.toLowerCase();
  }
}
