/**
 * New matches wait at the toss. These helpers walk through the first phases so
 * a test can start with a live set.
 */

/** Toss (the winner serves) and lineup: set 1 is live. */
export function begin(match, serving = 'home') {
  match.record('toss', { winner: serving, serving, left: 'home' });
  match.record('startSet');
  return match;
}

/** Whatever phases come next (a toss first when the next set needs one), then the set starts. */
export function advance(match, serving = 'home') {
  if (match.state.phase === 'toss') match.record('toss', { winner: serving, serving, left: 'home' });
  match.record('startSet');
  return match;
}
