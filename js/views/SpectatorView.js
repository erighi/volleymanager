import { h } from '../core/dom.js';
import { View } from '../core/View.js';

/**
 * Placeholder for the spectator role. The live view (scoreboard, courts, log) will read
 * the official record once scorer and spectator can share data (live sync).
 */
export class SpectatorView extends View {
  get title() {
    return 'Spectator';
  }

  render() {
    const { role } = this;
    return h(
      'main',
      { class: 'flex col gap-4 p-4 mx-auto w-full max-w-sm min-h-screen justify-center items-center text-center' },
      h('span', { class: 'text-xl', 'aria-hidden': 'true' }, role.icon),
      h('h1', { class: 'text-xl bold' }, role.label),
      h('p', { class: 'text-sm text-muted' }, 'The live view for spectators is coming with live sync. There is nothing to set up yet.'),
      h('a', { class: 'btn btn-primary', href: '#/' }, 'Choose another view'),
    );
  }
}
