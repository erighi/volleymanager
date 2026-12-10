import { GHOST_ID } from './constants.js';

/** Rotate a lineup one step: position 2 moves to 1, 1 moves to 6. */
export const rotate = (lineup) => [...lineup.slice(1), lineup[0]];

/** The six lineups a team will go through from `lineup`, the first being the current one. */
export function upcomingRotations(lineup) {
  const out = [];
  let current = [...lineup];
  for (let i = 0; i < 6; i += 1) {
    out.push(current);
    current = rotate(current);
  }
  return out;
}

/**
 * The lineup after `outId` leaves and the ghost takes position 6: the players shuffle one position
 * clockwise (the way a team rotates: 2 to 1, 1 to 6, 6 to 5 ...), one after another, until position 6 is the empty one.
 * Players before the leaver in that order stay where they are. The real players keep their order around the court.
 * `ghost` stands for the ghost in the lineup.
 */
export function withGhost(lineup, outId, ghost = GHOST_ID) {
  const p = lineup.indexOf(outId);
  if (p < 0) throw new RangeError('That player is not in the lineup');
  return [...lineup.slice(0, p), ...lineup.slice(p + 1), ghost];
}
