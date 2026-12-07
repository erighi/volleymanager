import { DomainError } from './errors.js';

const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const MAX_LOGO = 150_000; // characters of the data URL

/**
 * Who, where and when. Shared setup info, so it lives in the match info and
 * every role sees the same values.
 *
 *   date          local "YYYY-MM-DDTHH:mm" (what a datetime-local input gives),
 *                 kept as plain text so it never shifts with time zones
 *   venue         free text
 *   refereeName   the referee
 *   refereeTeam   the officiating team or crew, when the referee comes from one
 *   organizer     who runs the match or tournament, and organizerLogo its small picture (a data URL)
 *   matchType     pool, quarter-final, final, friendly ... free text
 *   matchNumber   the number of the match in the competition (free text, e.g. "12")
 *   court         the court it is played on (free text, e.g. "3")
 */
export class MatchDetails {
  constructor({ date = null, venue = '', refereeName = '', refereeTeam = '', organizer = '', organizerLogo = '', matchType = '', matchNumber = '', court = '' } = {}) {
    if (date && !LOCAL_DATE_TIME.test(date)) throw new DomainError('Enter a valid date and time');
    if (organizerLogo && !(String(organizerLogo).startsWith('data:image/') && String(organizerLogo).length <= MAX_LOGO)) {
      throw new DomainError('The organizer logo must be a small image');
    }
    this.date = date || null;
    this.venue = String(venue ?? '').trim();
    this.refereeName = String(refereeName ?? '').trim();
    this.refereeTeam = String(refereeTeam ?? '').trim();
    this.organizer = String(organizer ?? '').trim();
    this.organizerLogo = organizerLogo ? String(organizerLogo) : '';
    this.matchType = String(matchType ?? '').trim();
    this.matchNumber = String(matchNumber ?? '').trim();
    this.court = String(court ?? '').trim();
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
    return !this.date && !this.venue && !this.refereeLabel && !this.organizer && !this.matchType && !this.matchNumber && !this.court;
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
      organizer: this.organizer,
      organizerLogo: this.organizerLogo,
      matchType: this.matchType,
      matchNumber: this.matchNumber,
      court: this.court,
    };
  }

  static fromJSON(json) {
    return json instanceof MatchDetails ? json : new MatchDetails(json ?? {});
  }
}
