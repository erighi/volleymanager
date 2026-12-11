import { h } from '../core/dom.js';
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
      h('a', { class: 'btn btn-ghost btn-back', href: backHref, 'aria-label': 'Back' }, '←'),
      h('h1', { class: 'bold' }, title),
    ),
    form,
  );

/**
 * Ruleset dropdown with a live one-line preview and a link to manage rulesets.
 * Returns { node, selected() } where selected() is the chosen Ruleset.
 */
export function rulesetPicker(library, role, selectedId = library.default.id) {
  const editable = library.editable();
  const groups = [
    ['Built-in', library.builtIns()],
    ['Templates', editable.filter((r) => r.template)],
    ['My rulesets', editable.filter((r) => !r.template)],
  ].filter(([, list]) => list.length);

  const select = h(
    'select',
    { class: 'select', 'aria-label': 'Ruleset' },
    groups.map(([label, list]) =>
      h(
        'optgroup',
        { label },
        list.map((r) => h('option', { value: r.id, selected: r.id === selectedId }, r.name)),
      ),
    ),
  );
  const summary = h('span', { class: 'text-xs text-muted' });
  const update = () => (summary.textContent = library.get(select.value)?.config.summary() ?? '');
  select.addEventListener('change', update);
  update();

  const node = h(
    'div',
    { class: 'flex col gap-1' },
    h('span', { class: 'text-sm text-muted' }, 'Ruleset'),
    select,
    summary,
    h('a', { class: 'text-xs bold text-side', href: role.href('settings') }, 'Manage rulesets'),
  );
  return { node, selected: () => library.get(select.value) };
}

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
