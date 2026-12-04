import { h } from '../core/dom.js';
import { View } from '../core/View.js';
import { PICKER_ROLES } from '../roles/Role.js';
import { VERSION } from '../version.js';

/** First screen on every launch: who is using the app right now? */
export class RoleSelectView extends View {
  get title() {
    return 'Choose your view';
  }

  render() {
    return h(
      'main',
      { class: 'flex col gap-5 p-4 mx-auto w-full max-w-sm min-h-screen justify-center' },
      h(
        'header',
        { class: 'flex col items-center gap-2 text-center' },
        h('span', { class: 'text-xl', 'aria-hidden': 'true' }, '🏐'),
        h('h1', { class: 'text-xl bold' }, 'Volley Keeper'),
        h('p', { class: 'text-sm text-muted' }, 'How are you using the app today?'),
      ),
      h(
        'nav',
        { class: 'flex col gap-3', 'aria-label': 'Choose your view' },
        PICKER_ROLES.map((role) =>
          h(
            'a',
            { class: `card role-card side-${role.id} flex items-center gap-4`, href: role.href() },
            h('span', { class: 'text-xl shrink-0', 'aria-hidden': 'true' }, role.icon),
            h(
              'span',
              { class: 'flex col gap-1 grow' },
              h('span', { class: 'flex items-center gap-2' }, h('span', { class: 'text-lg bold' }, role.label), role.placeholder ? h('span', { class: 'chip' }, 'Coming soon') : null),
              h('span', { class: 'text-sm text-muted' }, role.summary),
            ),
            h('span', { class: 'text-lg text-muted', 'aria-hidden': 'true' }, '›'),
          ),
        ),
      ),
      h('p', { class: 'text-xs text-muted text-center' }, 'You can switch at any time from the home screen.'),
      h('p', { class: 'text-xs text-muted text-center tabular' }, `Version ${VERSION}`),
    );
  }
}
