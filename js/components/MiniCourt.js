import { Component } from '../core/Component.js';
import { cx, h } from '../core/dom.js';
import { COURT_LAYOUT } from '../models/constants.js';

/** A small court showing shirt numbers for one lineup. Position 1 (server) is outlined. */
export class MiniCourt extends Component {
  constructor({ team, lineup }) {
    super();
    Object.assign(this, { team, lineup });
  }

  render() {
    return h(
      'div',
      { class: 'mini-court' },
      COURT_LAYOUT.map((position) =>
        h(
          'span',
          { class: cx('mini-cell', position === 1 && 'is-server'), title: `Position ${position}` },
          String(this.team.player(this.lineup[position - 1]).number),
        ),
      ),
    );
  }
}
