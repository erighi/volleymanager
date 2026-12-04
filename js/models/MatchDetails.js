import { DomainError } from './errors.js';

const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/**
 * Who, where and when. Shared setup info, so it lives in the match info and
 * every role sees the same values.
 *
 *   date          local "YYYY-MM-DDTHH:mm" (what a datetime-local input gives),
 *                 kept as plain text so it never shifts with time zones
 *   venue         free text
 *   refereeName   the referee
 *   refereeTeam   the officiating team or crew, when the referee comes from one
 */
export class MatchDetails {
  constructor({ date = null, venue = '', refereeName = '', refereeTeam = '' } = {}) {
    if (date && !LOCAL_DATE_TIME.test(date)) throw new DomainError('Enter a valid date and time');
    this.date = date || null;
    this.venue = String(venue ?? '').trim();
    this.refereeName = String(refereeName ?? '').trim();
    this.refereeTeam = String(refereeTeam ?? '').trim();
  }

  /** Right now, as a datetime-local value. */
  static nowLocal(now = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }

  /** "Sat 5 Dec 2026, 14:30" in the viewer's language, or '' without a date. */
  get dateLabel() {
    if (!this.date) return '';
    return new Date(this.date).toLocaleString([], {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  /** "Name (Team)", whichever parts exist. */
  get refereeLabel() {
    const { refereeName: name, refereeTeam: team } = this;
    if (name && team) return `${name} (${team})`;
    return name || team;
  }

  get isEmpty() {
    return !this.date && !this.venue && !this.refereeLabel;
  }

  /** One line for cards: "Sat 5 Dec 2026, 14:30 · Sports Hall". */
  get line() {
    return [this.dateLabel, this.venue].filter(Boolean).join(' · ');
  }

  with(changes) {
    return new MatchDetails({ ...this.toJSON(), ...changes });
  }

  toJSON() {
    return {
      date: this.date,
      venue: this.venue,
      refereeName: this.refereeName,
      refereeTeam: this.refereeTeam,
    };
  }

  static fromJSON(json) {
    return json instanceof MatchDetails ? json : new MatchDetails(json ?? {});
  }
}
