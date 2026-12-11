import { h } from '../core/dom.js';
import { Incidents } from '../components/Incidents.js';
import { SetsRecap } from '../components/SetsRecap.js';
import { MatchView } from './MatchView.js';

/**
 * The spectator's board: the scorer's match, read-only. Score, both courts as they
 * stand on the floor, the phases (tap a finished one to review it) and the log.
 * It follows the scorer's record, so it updates by itself when that record changes.
 * Live sync will deliver the same record from another device.
 */
export class SpectatorMatchView extends MatchView {
  sidesOnScreen() {
    const { leftSide, rightSide } = this.match.state;
    return [leftSide, rightSide];
  }

  courtSideLabel(side) {
    return side === this.match.state.leftSide ? 'Left court' : 'Right court';
  }

  tabs() {
    return [
      { id: 'court', label: 'Court' },
      { id: 'events', label: 'Events' },
      { id: 'sets', label: 'Sets' },
      { id: 'log', label: 'Log' },
    ];
  }

  panel(tab) {
    if (tab === 'events') return new Incidents(this.match, { newestFirst: true }).render();
    if (tab === 'sets') return new SetsRecap(this.match).render();
    return null;
  }

  controls() {
    return h('p', { class: 'text-xs text-muted text-center', 'aria-label': 'Read only' }, 'Read-only board. It follows the scorer and updates by itself.');
  }
}
