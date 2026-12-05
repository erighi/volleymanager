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
export const CREDITED_REASONS = new Set(['attack', 'ace', 'block']);

/** Playing positions a coach gives each player of a team. */
export const POSITIONS = Object.freeze({
  S: 'Setter',
  O: 'Opposite',
  H: 'Outside hitter',
  M: 'Middle blocker',
  L: 'Libero',
});
export const MAX_LIBEROS = 2;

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
