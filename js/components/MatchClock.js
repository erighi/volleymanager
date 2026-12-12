import { Component } from '../core/Component.js';
import { cx, h } from '../core/dom.js';

const mmss = (ms) => {
  const total = Math.ceil(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

/**
 * Countdown against the ruleset's time limit. Repaints itself every second and
 * stops as soon as its element leaves the page, so re-rendering the parent
 * never leaves timers behind.
 */
export class MatchClock extends Component {
  constructor(match) {
    super();
    this.match = match;
  }

  render() {
    const el = h('span', { role: 'timer', class: 'tabular bold' });
    this.#paint(el);
    const timer = setInterval(() => {
      if (!el.isConnected) return clearInterval(timer);
      this.#paint(el);
    }, 1000);
    return el;
  }

  #paint(el) {
    const { state, config } = this.match;
    const finished = state.status === 'finished' || state.status === 'awaiting_end';
    const up = state.isTimeUp();
    const left = state.timeLeftMs();

    el.className = cx('tabular bold', up && 'text-danger');
    el.textContent = finished
      ? `Played ${mmss(state.elapsedMs())}`
      : up
        ? `Time up (${config.timeLimitMin} min)`
        : `${mmss(left)} left`;
  }
}
