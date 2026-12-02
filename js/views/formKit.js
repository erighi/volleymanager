import { h } from '../core/dom.js';
import { MatchConfig } from '../models/MatchConfig.js';
import { DomainError } from '../models/errors.js';
import { Toast } from '../ui/Toast.js';

/** Small form helpers shared by the "new …" screens. */
export const field = (label, control, hint = null) =>
  h(
    'label',
    { class: 'flex col gap-1' },
    h('span', { class: 'text-sm text-muted' }, label),
    control,
    hint ? h('span', { class: 'text-xs text-muted' }, hint) : null,
  );

export const formShell = (title, form, backHref) =>
  h(
    'main',
    { class: 'flex col gap-4 p-4 mx-auto w-full max-w-sm' },
    h(
      'header',
      { class: 'flex items-center gap-2' },
      h('a', { class: 'btn btn-ghost btn-sm', href: backHref, 'aria-label': 'Back' }, '←'),
      h('h1', { class: 'bold' }, title),
    ),
    form,
  );

export const formatSelect = (selected = 3) =>
  h(
    'select',
    { class: 'select', name: 'bestOf' },
    [
      [1, 'Single set'],
      [3, 'Best of 3'],
      [5, 'Best of 5'],
    ].map(([value, label]) => h('option', { value, selected: value === selected }, label)),
  );

export const readConfig = (select) => new MatchConfig({ bestOf: Number(select.value) });

/** Run `action`; show rule errors as a toast instead of crashing. */
export function attempt(action) {
  try {
    return action();
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    Toast.error(error.message);
    return null;
  }
}
