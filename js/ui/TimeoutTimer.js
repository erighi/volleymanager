import { cx, h } from '../core/dom.js';

/**
 * The countdown shown while a timeout is on: a small panel pinned to the bottom of the screen,
 * above everything else but well clear of the scoreboard. It flashes for the last seconds and
 * goes away by itself shortly after it reaches zero. One at a time.
 */
export class TimeoutTimer {
  static SECONDS = 30;
  static FLASH_SECONDS = 5;
  static #el = null;
  static #tick = 0;

  /** Starts the countdown for the team called `name` (`side` gives it its colour). */
  static start(side, name, { seconds = TimeoutTimer.SECONDS, now = () => Date.now() } = {}) {
    TimeoutTimer.stop();
    const endsAt = now() + seconds * 1000;
    const label = h('span', { class: 'text-xs bold upper text-side truncate' }, `${name} timeout`);
    const count = h('span', { class: 'timeout-count bold tabular', 'aria-live': 'off' }, String(seconds));
    const close = h('button', { class: 'btn btn-sm', type: 'button', 'aria-label': 'Close timeout timer', onClick: () => TimeoutTimer.stop() }, 'Close');
    const el = h('div', { class: `timeout-timer side-${side}`, role: 'group', 'aria-label': 'Timeout timer' }, label, count, close);
    document.body.append(el);
    TimeoutTimer.#el = el;
    const update = () => {
      const left = Math.max(0, Math.ceil((endsAt - now()) / 1000));
      count.textContent = left === 0 ? 'Time' : String(left);
      const flashing = left > 0 && left <= TimeoutTimer.FLASH_SECONDS;
      el.className = cx(`timeout-timer side-${side}`, flashing && 'is-flashing', left === 0 && 'is-over');
      if (left === 0) {
        clearInterval(TimeoutTimer.#tick);
        TimeoutTimer.#tick = setTimeout(() => TimeoutTimer.stop(), 4000);
      }
    };
    TimeoutTimer.#tick = setInterval(update, 250);
    update();
    return el;
  }

  static stop() {
    clearInterval(TimeoutTimer.#tick);
    clearTimeout(TimeoutTimer.#tick);
    TimeoutTimer.#el?.remove();
    TimeoutTimer.#el = null;
  }
}
