export const SIDES = Object.freeze(['home', 'away']);
export const otherSide = (side) => (side === 'home' ? 'away' : 'home');

/** Why a point was won. Only the first three credit an individual player. */
export const REASONS = Object.freeze({
  attack: 'Attack',
  ace: 'Ace',
  block: 'Block',
  opp_error: 'Opp. error',
  other: 'Point',
});
export const CREDITED_REASONS = new Set(['attack', 'ace', 'block']);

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
