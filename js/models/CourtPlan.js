import { QrCode } from '../core/QrCode.js';
import { Match } from './Match.js';
import { MatchConfig } from './MatchConfig.js';
import { MatchDetails } from './MatchDetails.js';
import { Team } from './Team.js';

const toBase64Url = (text) => {
  let binary = '';
  new TextEncoder().encode(text).forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromBase64Url = (data) => {
  const binary = atob(data.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
};

/**
 * The matches of one tournament court, small enough to travel inside a QR code link.
 * The app has no server, so the link itself carries the list: scanning it on the scorer's
 * phone shows that court's matches and can start each one (teams get a numbered default roster).
 */
export class CourtPlan {
  constructor({ tournamentId, name, venue = '', organizer = '', court, config, matches }) {
    this.tournamentId = tournamentId;
    this.name = name;
    this.venue = venue;
    this.organizer = organizer;
    this.court = court;
    this.config = config; // MatchConfig
    this.matches = matches; // [{ fixtureId, number, date, home, away }]
  }

  /** The plan for one court of a tournament, matches in tournament order. */
  static forCourt(tournament, court) {
    const matches = tournament.fixtures
      .map((fixture, i) => ({ fixture, number: i + 1 }))
      .filter(({ fixture }) => (fixture.court ?? '') === court)
      .map(({ fixture, number }) => ({
        fixtureId: fixture.id,
        number,
        date: fixture.date ?? null,
        home: tournament.team(fixture.homeId).name,
        away: tournament.team(fixture.awayId).name,
      }))
      .sort((a, b) => (a.date ?? '￿').localeCompare(b.date ?? '￿') || a.number - b.number);
    return new CourtPlan({
      tournamentId: tournament.id,
      name: tournament.name,
      venue: tournament.venue,
      organizer: tournament.organizer,
      court,
      config: tournament.config,
      matches,
    });
  }

  toJSON() {
    return {
      v: 1,
      i: this.tournamentId,
      t: this.name,
      e: this.venue,
      o: this.organizer,
      c: this.court,
      k: this.config.toJSON(),
      m: this.matches.map((m) => [m.fixtureId, m.number, m.date, m.home, m.away]),
    };
  }

  /** The text after `#/court/` in the link. */
  encode() {
    return toBase64Url(JSON.stringify(this.toJSON()));
  }

  /** Null when the data is not a court plan. */
  static decode(data) {
    try {
      const json = JSON.parse(fromBase64Url(String(data)));
      if (json?.v !== 1 || !Array.isArray(json.m) || !json.c) return null;
      return new CourtPlan({
        tournamentId: json.i,
        name: json.t,
        venue: json.e ?? '',
        organizer: json.o ?? '',
        court: String(json.c),
        config: MatchConfig.fromJSON(json.k),
        matches: json.m.map(([fixtureId, number, date, home, away]) => ({ fixtureId, number, date, home, away })),
      });
    } catch {
      return null;
    }
  }

  /** The full link for the QR code, e.g. https://host/app/#/court/<data>; the page asks scorer or coach. */
  link(base) {
    return `${base}#/court/${this.encode()}`;
  }

  /** The QR matrix for this court, or null when it holds too many matches for one code. */
  qr(base) {
    const link = this.link(base);
    return QrCode.fits(link) ? QrCode.encode(link) : null;
  }

  /** Create the match for one entry (no tournament on this device: it is an ordinary scorer match). */
  createMatch(entry, role) {
    return Match.create({
      config: this.config,
      home: new Team({ name: entry.home }), // rosters are entered at the court, before the match
      away: new Team({ name: entry.away }),
      fixtureId: entry.fixtureId,
      details: new MatchDetails({
        date: entry.date ?? MatchDetails.nowLocal(),
        venue: this.venue,
        organizer: this.organizer,
        matchNumber: String(entry.number),
        court: this.court,
      }),
      role,
    });
  }
}
