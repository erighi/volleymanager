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
