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

/** Skills the coach scouts; each touch gets one of the five LEVELS below. */
export const SKILLS = Object.freeze({
  serve: 'Serve',
  receive: 'Receive',
  set: 'Set',
  attack: 'Attack',
  block: 'Block',
});
/**
 * The five levels of a scouted action, from the coach's point of view (value is what averages are made of).
 * Records made before 0.105 used four grades, 0 Error, 1 Poor, 2 Good, 3 Perfect: LEGACY_GRADE_LEVEL maps them.
 */
export const LEVELS = Object.freeze([
  { value: -2, symbol: '--', name: 'Failure', meaning: 'Failure: a point for the opponent' },
  { value: -1, symbol: '-', name: 'Too easy', meaning: 'Not a point, but a ball too easy for the opponent to play (for example an easy serve to the libero)' },
  { value: 0, symbol: '0', name: 'Neutral', meaning: 'Neutral' },
  { value: 1, symbol: '+', name: 'Difficult', meaning: 'A ball that is difficult for the opponent to play' },
  { value: 2, symbol: '++', name: 'Perfect', meaning: 'Perfect: our point (ace, attack) or a perfect pass or set' },
]);
export const LEGACY_GRADE_LEVEL = Object.freeze([-2, -1, 1, 2]);
/** "+1", "0", "-2": a level or an average with its sign. */
export const signed = (n) => (n > 0 ? `+${n}` : String(n));

/** In a deciding set the teams change sides when the first team reaches this many points. */
export const SIDE_SWITCH_POINTS = 8;

/** Who signs the scoresheet after the match, in the order of its boxes. */
export const MATCH_SIGNERS = { captainHome: 'Home captain', captainAway: 'Away captain', referee1: '1st Referee', referee2: '2nd Referee', scorer: 'Scorer' };

/** Disciplinary cards, recorded as remarks (annotation only: nothing changes in the score, the serve or the lineup). */
export const SANCTIONS = {
  yellow: 'Yellow card',
  red: 'Red card',
  yellowRed: 'Red and yellow cards together',
  disqualification: 'Red and yellow cards apart',
};

/** The official term, whether it is a sanction, and what it means in the rules, for each card. */
export const SANCTION_RULES = {
  yellow: { term: 'Warning', sanction: false, effect: 'formal notice, no point lost' },
  red: { term: 'Penalty', sanction: true, effect: 'point and serve to the opponent' },
  yellowRed: { term: 'Expulsion', sanction: true, effect: 'out for the rest of the set' },
  disqualification: { term: 'Disqualification', sanction: true, effect: 'out for the rest of the match' },
};

/**
 * The 5 player rule (an option of custom rules): a team that is a player short plays with a "ghost" in position 6.
 * The ghost is a lineup entry (not a player); it rotates like anyone, and when it reaches position 1 the team
 * loses the serve (no point for the other team).
 */
export const GHOST_ID = 'ghost';

/**
 * How much the coach scouts. A device setting.
 *  basic  only how each point was won or lost
 *  serve  basic plus a rating of every serve of ours (serve first, then the point buttons)
 *  full   serve flow plus ratings of receive, set, attack and block from the court
 */
export const SCOUTING_MODES = Object.freeze([
  { id: 'basic', name: 'Basic', hint: 'Only how each point was won or lost' },
  { id: 'serve', name: 'Serve flow', hint: 'Rate each of our serves, then say how the point was won or lost' },
  { id: 'full', name: 'Full', hint: 'Serve flow, plus receive, set, attack and block ratings from the court' },
]);
