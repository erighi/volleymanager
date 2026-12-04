import { Component } from '../core/Component.js';
import { h } from '../core/dom.js';
import { MatchDetails } from '../models/MatchDetails.js';

/**
 * Date, venue and referee inputs for a match, used by the new-match form and
 * the edit dialog. `read()` builds a MatchDetails (throws DomainError on a bad
 * date). Phases are not edited here; they carry over unchanged.
 */
export class MatchDetailsFields extends Component {
  #inputs;

  constructor(details = new MatchDetails({ date: MatchDetails.nowLocal() })) {
    super();
    this.details = details;
    const text = (value, label, placeholder) =>
      h('input', { class: 'input', value, placeholder, 'aria-label': label });
    this.#inputs = {
      date: h('input', { class: 'input', type: 'datetime-local', value: details.date ?? '', 'aria-label': 'Date and time' }),
      venue: text(details.venue, 'Venue', 'e.g. Sports Hall'),
      refereeName: text(details.refereeName, 'Referee', 'Name'),
      refereeTeam: text(details.refereeTeam, 'Referee team', 'Officiating team (optional)'),
    };
  }

  render() {
    const row = (label, input) =>
      h('label', { class: 'flex col gap-1' }, h('span', { class: 'text-sm text-muted' }, label), input);
    const { date, venue, refereeName, refereeTeam } = this.#inputs;
    return h(
      'div',
      { class: 'flex col gap-3' },
      row('Date and time', date),
      row('Venue', venue),
      row('Referee', refereeName),
      row('Referee team', refereeTeam),
    );
  }

  read() {
    const { date, venue, refereeName, refereeTeam } = this.#inputs;
    return this.details.with({
      date: date.value || null,
      venue: venue.value,
      refereeName: refereeName.value,
      refereeTeam: refereeTeam.value,
    });
  }
}
