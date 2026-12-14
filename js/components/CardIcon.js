import { h } from '../core/dom.js';

/**
 * The cards of the rules as small drawn cards (no emoji: they look different on every phone):
 *   yellow            one yellow card (warning)
 *   red               one red card (penalty)
 *   yellowRed         a red and a yellow card held together (expulsion)
 *   disqualification  a red and a yellow card apart (disqualification)
 * Decoration only: the words stay next to it.
 */
const yellow = () => h('span', { class: 'card-icon is-yellow' });
const red = () => h('span', { class: 'card-icon is-red' });

export function cardIcon(kind) {
  switch (kind) {
    case 'yellow':
      return h('span', { class: 'card-icons', 'aria-hidden': 'true' }, yellow());
    case 'red':
      return h('span', { class: 'card-icons', 'aria-hidden': 'true' }, red());
    case 'yellowRed':
      return h('span', { class: 'card-icons is-together', 'aria-hidden': 'true' }, yellow(), red());
    case 'disqualification':
      return h('span', { class: 'card-icons is-apart', 'aria-hidden': 'true' }, yellow(), red());
    default:
      return null;
  }
}
