import { h } from '../core/dom.js';
import { Incidents } from '../components/Incidents.js';
import { SetsRecap } from '../components/SetsRecap.js';
import { MatchView } from './MatchView.js';

/**
 * The spectator's board: the scorer's match, read-only, and nothing more than a spectator needs: the score, both courts as
 * they stand on the floor with shirt numbers only (never player names), the score of every set played, and the timeouts and
 * substitutions used. No log, no incidents, no names. It follows the scorer's record, so it updates by itself.
 */
export class SpectatorMatchView extends MatchView {
  /** The limited board. A subclass that reads the whole record (the scorer's own finished match) turns it off. */
  get limited() {
    return true;
  }

  get showsNames() {
    return !this.limited;
  }

  sidesOnScreen() {
    const { leftSide, rightSide } = this.match.state;
    return [leftSide, rightSide];
  }

  courtSideLabel(side) {
    return side === this.match.state.leftSide ? 'Left court' : 'Right court';
  }

  tabs() {
    return this.limited
      ? [
          { id: 'court', label: 'Court' },
          { id: 'sets', label: 'Sets' },
        ]
      : [
          { id: 'court', label: 'Court' },
          { id: 'events', label: 'Events' },
          { id: 'sets', label: 'Sets' },
          { id: 'log', label: 'Log' },
        ];
  }

  panel(tab) {
    if (tab === 'events' && !this.limited) return new Incidents(this.match, { newestFirst: true }).render();
    if (tab === 'sets') return new SetsRecap(this.match, { basic: this.limited }).render();
    return null;
  }

  /** Under each court: the timeouts and substitutions used in the current set. */
  courtFooter(side) {
    const { state, config } = this.match;
    const set = state.current;
    if (!set) return null;
    const of = (used, limit) => (limit === null || limit === undefined ? `${used}` : `${used}/${limit}`);
    return h('p', { class: 'text-xs text-muted text-center', 'aria-label': 'Timeouts and substitutions this set' }, `Timeouts ${of(set.timeouts[side], config.timeoutsPerSet)} · Substitutions ${of(set.subs[side], config.subsPerSet)}`);
  }

  controls() {
    return h('p', { class: 'text-xs text-muted text-center', 'aria-label': 'Read only' }, 'Read-only board. It follows the scorer and updates by itself.');
  }
}
