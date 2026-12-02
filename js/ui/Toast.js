import { cx, h } from '../core/dom.js';

/** One transient message at a time. */
export class Toast {
  static #el = null;
  static #timer = 0;

  static show(message, { error = false, ms = 2400 } = {}) {
    Toast.#el?.remove();
    clearTimeout(Toast.#timer);
    Toast.#el = h('div', { class: cx('toast', error && 'is-error'), role: 'status' }, message);
    document.body.append(Toast.#el);
    Toast.#timer = setTimeout(() => Toast.#el?.remove(), ms);
  }

  static error(message) {
    Toast.show(message, { error: true, ms: 3200 });
  }
}
