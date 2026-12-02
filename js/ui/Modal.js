import { h } from '../core/dom.js';

/** Bottom-sheet dialog. `Modal.open(title, body)` returns a `close()` function. */
export class Modal {
  static open(title, body) {
    const close = () => {
      backdrop.remove();
      document.removeEventListener('keydown', onKey);
    };
    const onKey = (e) => e.key === 'Escape' && close();

    const backdrop = h(
      'div',
      {
        class: 'modal-backdrop',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': title,
        onClick: (e) => e.target === backdrop && close(),
      },
      h(
        'div',
        { class: 'modal flex col gap-4 w-full' },
        h(
          'div',
          { class: 'flex justify-between items-center' },
          h('h2', { class: 'text-lg' }, title),
          h('button', { class: 'btn btn-ghost btn-sm', 'aria-label': 'Close', onClick: close }, '✕'),
        ),
        typeof body === 'function' ? body(close) : body,
      ),
    );
    document.addEventListener('keydown', onKey);
    document.body.append(backdrop);
    return close;
  }
}
