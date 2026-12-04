import { Component } from '../core/Component.js';
import { cx, h } from '../core/dom.js';

/**
 * The match sequence as a row of steps: toss, lineup, set 1, lineup, set 2 ...
 * (a toss again before the deciding set) ... end. Done steps are filled, the
 * current step is outlined, unplayed steps after an early finish are struck out.
 */
export class PhaseStrip extends Component {
  constructor(match) {
    super();
    this.match = match;
  }

  render() {
    return h(
      'ol',
      { class: 'flex wrap gap-2', 'aria-label': 'Match phases' },
      this.match.state.phasePlan().map((item) =>
        h(
          'li',
          {
            class: cx('chip', `chip-${item.status}`),
            'aria-current': item.status === 'current' ? 'step' : null,
            title: item.status,
          },
          item.label,
        ),
      ),
    );
  }
}
