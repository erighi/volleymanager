import { Component } from '../core/Component.js';
import { h } from '../core/dom.js';
import { Incidents } from './Incidents.js';

const minutes = (ms) => (ms == null ? null : `${Math.max(1, Math.round(ms / 60000))} min`);

/** A recap of every set already played: score, winner, length, key numbers and what happened in it. */
export class SetsRecap extends Component {
  /** `basic`: the spectator's version, the score of each set with its timeouts and substitutions, and nothing else. */
  constructor(match, { basic = false } = {}) {
    super();
    this.match = match;
    this.basic = basic;
  }

  render() {
    const { match } = this;
    const { state } = match;
    const done = state.sets.filter((s) => s.winner);
    if (!done.length) return h('section', { class: 'card', 'aria-label': 'Previous sets' }, h('p', { class: 'text-sm text-muted' }, 'No set has finished yet.'));
    const name = (side) => match.team(side).name;
    return h(
      'div',
      { class: 'flex col gap-3', 'aria-label': 'Previous sets' },
      ...done.map((set) => {
        const r = state.setRecap(set.number);
        const facts = [
          this.basic ? null : minutes(r.durationMs),
          `Timeouts ${r.timeouts.home}–${r.timeouts.away}`,
          `Substitutions ${r.subs.home}–${r.subs.away}`,
          this.basic ? null : `Longest run ${r.longestRun.home}–${r.longestRun.away}`,
          this.basic ? null : `Lead changes ${r.leadChanges}`,
        ].filter(Boolean);
        return h(
          'section',
          { class: 'card flex col gap-2', 'aria-label': `Set ${set.number} recap` },
          h(
            'div',
            { class: 'flex justify-between items-center' },
            h('h2', { class: 'text-sm upper text-muted bold' }, `Set ${set.number}`),
            h('span', { class: 'bold tabular' }, `${name('home')} ${r.score.home}–${r.score.away} ${name('away')}`),
          ),
          h('p', { class: 'text-sm' }, `${name(r.winner)} won the set`),
          h('p', { class: 'text-xs text-muted' }, facts.join(' · ')),
          this.basic ? null : new Incidents(match, { setNumber: set.number }).render(),
        );
      }),
    );
  }
}
