export const SIDES = Object.freeze(['home', 'away']);
export const otherSide = (side) => (side === 'home' ? 'away' : 'home');

/**
 * How a point was won, named from the winner's side. Only the coach records this; the scorer
 * records that a team won the rally and nothing more. attack, ace and block can credit a
 * player of the winning team; `error` (the other team gave the point away) can name the
 * player of the losing team who made the error.
 */
export const REASONS = Object.freeze({
  attack: 'Attack',
  ace: 'Ace',
  block: 'Block',
  error: 'Error by the other team',
  other: 'Point',
});
/** Why a set can be stopped before it is won on the court. */
export const EARLY_REASONS = Object.freeze({
  forfeit: 'Forfeit',
  safety: 'Venue or safety conditions',
  other: 'Other reason',
});

export const CREDITED_REASONS = new Set(['attack', 'ace', 'block']);

/** Playing positions a coach gives each player of a team. */
export const POSITIONS = Object.freeze({
  S: 'Setter',
  O: 'Opposite',
  H: 'Outside hitter',
  M: 'Middle blocker',
  L: 'Libero',
});
/** A roster is up to 12 players plus up to 2 liberos. */
export const MAX_PLAYERS = 12;
export const MAX_LIBEROS = 2;

/**
 * The roles of the six starters in rotation order (position 1 first), for each formation. Players
 * three seats apart face each other across the court: setter and opposite, the two outside hitters,
 * the two middles. In a 6-2 and a 4-2 the opposite is a second setter.
 */
export const LINEUP_PATTERNS = Object.freeze({
  '5-1': ['S', 'H', 'M', 'O', 'H', 'M'],
  '6-2': ['S', 'H', 'M', 'S', 'H', 'M'],
  '4-2': ['S', 'H', 'M', 'S', 'H', 'M'],
});

/** The systems of play a coach can note for their team. */
export const FORMATIONS = Object.freeze({
  '5-1': '5-1',
  '4-2': '4-2',
  '6-2': '6-2',
  none: 'None',
});
export const MAX_ROSTER = MAX_PLAYERS + MAX_LIBEROS;

/** Court positions in display order: front row (4-3-2) then back row (5-6-1). */
export const COURT_LAYOUT = Object.freeze([4, 3, 2, 5, 6, 1]);

/** Skills the coach scouts, and the 0 to 3 grade scale used for every skill. */
export const SKILLS = Object.freeze({
  serve: 'Serve',
  receive: 'Receive',
  attack: 'Attack',
  block: 'Block',
});
export const GRADES = Object.freeze(['Error', 'Poor', 'Good', 'Perfect']);

/** In a deciding set the teams change sides when the first team reaches this many points. */
export const SIDE_SWITCH_POINTS = 8;

/** Who signs the scoresheet after the match, in the order of its boxes. */
export const MATCH_SIGNERS = { captainHome: 'Home captain', captainAway: 'Away captain', referee1: '1st Referee', referee2: '2nd Referee', scorer: 'Scorer' };

/** Disciplinary sanctions, recorded as remarks. */
export const SANCTIONS = { yellow: 'Yellow card', red: 'Red card', yellowRed: 'Yellow and red card' };

/**
 * The 5 player rule (an option of custom rules): a team that is a player short plays with a "ghost" in position 6.
 * The ghost is a lineup entry (not a player); it rotates like anyone, and when it reaches position 1 the team
 * loses the serve (no point for the other team).
 */
export const GHOST_ID = 'ghost';
