import { Component } from '../core/Component.js';
import { cx, h } from '../core/dom.js';

/**
 * The trail of the match so far: Toss › Lineup › Whistle › Set 1 › Lineup › Whistle › Set 2 ...
 * (a toss again before the deciding set) … End. It fills in as the match advances, so only
 * the phases reached are shown, and the last one is the current phase.
 */
export class Breadcrumbs extends Component {
  constructor(match) {
    super();
    this.match = match;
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
            item.label,
          ),
        ),
      ),
    );
  }
}
