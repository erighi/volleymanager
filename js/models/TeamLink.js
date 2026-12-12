import { Team } from './Team.js';
import { DomainError } from './errors.js';

/**
 * A coach invited to a match online is assigned a team by name. If the coach has a team of the same name in
 * their own library they can use it, so the players keep their identity and their stats carry over. The name
 * has to match; otherwise the coach adds the team's players to a new team, or asks the organizer to correct the name.
 *
 * The link lives in the coach's own record (`meta.teamLink`), never in the shared match info.
 */

/** Names are compared without case, accents, extra spaces or surrounding punctuation: "  Faucons de Liège " = "faucons de liege". */
export function normalizeName(name) {
  return String(name ?? '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export const sameName = (a, b) => normalizeName(a) !== '' && normalizeName(a) === normalizeName(b);

/**
 * What the coach can do about the team they were assigned. `assignedName` is the team's name on the server,
 * `match` the coach's view of the match, `library` the coach's team library (Team[]).
 *
 *   linked   already using a library team in this match
 *   locked   the coach has already recorded events: the roster can no longer change
 *   link     a library team has the same name: use it
 *   create   no library team of that name: add one from the players listed for this match
 *   rename   the match lists this team under another name: ask the organizer to correct it
 *   none     nothing to do (no assigned team known)
 */
export function planTeamLink({ match, assignedName, library }) {
  if (match.isLinked) return { kind: 'linked', side: match.teamLinkSide, team: match[match.teamLinkSide] };
  if (!assignedName) return { kind: 'none' };
  if (match.events.length) return { kind: 'locked' };
  const side = ['home', 'away'].find((s) => sameName(match[s].name, assignedName)) ?? null;
  if (!side) return { kind: 'rename', assignedName, listedAs: [match.home.name, match.away.name] };
  const local = library.find((team) => sameName(team.name, assignedName));
  return local ? { kind: 'link', side, local } : { kind: 'create', side, assignedName: match[side].name };
}

/** Use a library team in this match: a snapshot, so the library team keeps its player ids (and so the stats). */
export function linkLibraryTeam(match, side, libraryTeam) {
  match.linkTeam(side, libraryTeam.snapshot());
}

/** No library team of that name: save the match's players as a new library team, then use it. Returns the library team. */
export function createFromMatch(match, side, teams) {
  const listed = match[side];
  const team = new Team({ name: listed.name, players: listed.players.map((p) => p.toJSON()), captainId: listed.captainId });
  teams.save(team);
  const saved = teams.get(team.id);
  linkLibraryTeam(match, side, saved);
  return saved;
}

/** The text a coach sends to ask for a name correction. */
export function renameRequest({ assignedName, listedAs, matchTitle }) {
  return `Hello, I am assigned to the team "${assignedName}" but the match ${matchTitle} lists it as ${listedAs.map((n) => `"${n}"`).join(' / ')}. Could you correct the team name so my team and player stats carry over? Thank you.`;
}

export { DomainError };
