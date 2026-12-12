import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GHOST_ID } from '../js/models/constants.js';
import { Match } from '../js/models/Match.js';
import { MatchConfig } from '../js/models/MatchConfig.js';
import { Team } from '../js/models/Team.js';
import { rotate, withGhost } from '../js/models/rotation.js';
import { DomainError } from '../js/models/errors.js';

const config = (extra = {}) => new MatchConfig({ fivePlayerRule: true, setPoints: 25, ...extra });
const newMatch = (cfg = config()) => Match.create({ config: cfg, home: Team.withDefaultRoster('H'), away: Team.withDefaultRoster('A'), role: 'scorer' });
const ids = (match, side) => match.state.current.lineups[side];

/** Toss (home serves, left), lineups, whistle. `homeLineup` replaces the default lineup of the home team. */
const begin = (match, homeLineup) => {
  match.record('toss', { winner: 'home', choice: 'serve', left: 'home' });
  const lineups = { home: homeLineup ?? match.home.defaultLineup(), away: match.away.defaultLineup() };
  match.record('lineup', { lineups, gameCaptains: {} });
  match.record('startSet', {});
  return match;
};
const score = (match, side, n = 1) => {
  for (let i = 0; i < n; i += 1) match.record('point', { side });
};

test('withGhost: the ghost takes position 6 and players shuffle clockwise, the way a team rotates', () => {
  const l = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
  assert.deepEqual(withGhost(l, 'p6', 'G'), ['p1', 'p2', 'p3', 'p4', 'p5', 'G']); // already in 6: nobody moves
  assert.deepEqual(withGhost(l, 'p1', 'G'), ['p2', 'p3', 'p4', 'p5', 'p6', 'G']); // everyone one step clockwise
  assert.deepEqual(withGhost(l, 'p3', 'G'), ['p1', 'p2', 'p4', 'p5', 'p6', 'G']); // 4, 5 and 6 move; 1 and 2 stay
  assert.deepEqual(withGhost(l, 'p5', 'G'), ['p1', 'p2', 'p3', 'p4', 'p6', 'G']); // only 6 moves, to 5
  for (const out of l) {
    const after = withGhost(l, out, 'G');
    assert.equal(after[5], 'G');
    assert.equal(after.filter((x) => x !== 'G').length, 5);
    // the five real players keep their order around the court
    const cyc = (arr) => { const i = arr.indexOf('p1' === out ? 'p2' : 'p1'); return [...arr.slice(i), ...arr.slice(0, i)].filter((x) => x !== 'G' && x !== out); };
    assert.deepEqual(cyc(after), cyc(l));
  }
});

test('the ghost is only allowed when the rules have the 5 player rule, and only in position 6', () => {
  const lineup = (m) => [...m.home.defaultLineup().slice(0, 5), GHOST_ID];
  const off = newMatch(config({ fivePlayerRule: false }));
  off.record('toss', { winner: 'home', choice: 'serve', left: 'home' });
  assert.throws(() => off.record('lineup', { lineups: { home: lineup(off), away: off.away.defaultLineup() }, gameCaptains: {} }), /not part of the rules/);
  const on = newMatch();
  on.record('toss', { winner: 'home', choice: 'serve', left: 'home' });
  const wrong = [GHOST_ID, ...on.home.defaultLineup().slice(0, 5)];
  assert.throws(() => on.record('lineup', { lineups: { home: wrong, away: on.away.defaultLineup() }, gameCaptains: {} }), /position 6/);
});

test('start with five: the ghost rotates, and reaching position 1 loses the serve without a point', () => {
  const m = newMatch();
  const five = [...m.home.defaultLineup().slice(0, 5), GHOST_ID];
  begin(m, five);
  assert.equal(m.state.current.serving, 'home');
  // away wins the serve, then home wins it back four times: the ghost moves 6 -> 5 -> 4 -> 3 -> 2
  let homeRotations = 0;
  for (let i = 0; i < 4; i += 1) {
    score(m, 'away'); // away serves
    score(m, 'home'); // home side-out: rotates
    homeRotations += 1;
    assert.equal(ids(m, 'home').indexOf(GHOST_ID), 5 - homeRotations, `ghost after ${homeRotations} rotations`);
    assert.equal(m.state.current.serving, 'home');
  }
  assert.equal(ids(m, 'home')[1], GHOST_ID);
  const scoreBefore = { ...m.state.current.score };
  score(m, 'away'); // away serves again
  const awayRotationsBefore = m.state.current.rotations.away;
  score(m, 'home'); // home wins the rally: rotation puts the ghost in position 1
  const set = m.state.current;
  assert.equal(set.lineups.home[0], GHOST_ID, 'the ghost is in position 1');
  // the ghost reached position 1 (home won a point for the rally), then the serve was lost with no extra point
  assert.equal(set.score.home, scoreBefore.home + 1, 'only the rally point counted');
  assert.equal(set.score.away, scoreBefore.away + 1, 'away got no point for the ghost');
  assert.equal(set.serving, 'away', 'serve passes to away');
  assert.equal(set.rotations.away, awayRotationsBefore + 1, 'away rotates when it gains the serve');
  assert.ok(m.state.log.some((e) => e.type === 'ghostServe' && e.side === 'home'));
});

test('when the team gets the serve back the ghost moves out of position 1 and a real player serves', () => {
  const m = newMatch();
  begin(m, [...m.home.defaultLineup().slice(0, 5), GHOST_ID]);
  for (let i = 0; i < 4; i += 1) { score(m, 'away'); score(m, 'home'); }
  score(m, 'away'); score(m, 'home'); // ghost in 1: serve lost to away
  assert.equal(m.state.current.serving, 'away');
  score(m, 'home'); // home wins the rally on away's serve: side-out, rotates: ghost goes 1 -> 6
  assert.equal(ids(m, 'home')[5], GHOST_ID);
  assert.equal(m.state.current.serving, 'home');
  assert.notEqual(ids(m, 'home')[0], GHOST_ID);
});

test('both teams with a ghost: the serve cannot loop for ever', () => {
  const m = newMatch();
  m.record('toss', { winner: 'home', choice: 'serve', left: 'home' });
  const mk = (t) => [...t.defaultLineup().slice(0, 5), GHOST_ID];
  m.record('lineup', { lineups: { home: mk(m.home), away: mk(m.away) }, gameCaptains: {} });
  m.record('startSet', {});
  for (let i = 0; i < 40; i += 1) { score(m, i % 2 ? 'away' : 'home'); }
  assert.ok(m.state.current.score.home + m.state.current.score.away === 40, 'every rally still scores exactly one point');
  assert.ok(m.state.isLive);
});

test('a player leaves in the middle of a set: the ghost takes position 6', () => {
  const m = begin(newMatch());
  const before = [...ids(m, 'home')];
  const leaver = before[2]; // position 3
  m.record('fivePlayers', { side: 'home', outId: leaver, reason: 'injury' });
  const after = ids(m, 'home');
  assert.equal(after[5], GHOST_ID);
  assert.deepEqual(after, [before[0], before[1], before[3], before[4], before[5], GHOST_ID]);
  assert.ok(m.state.out.home.has(leaver));
  assert.equal(m.state.benchOf('home').some((p) => p.id === leaver), false, 'the leaver is not on the bench');
  const remark = m.state.remarks().at(-1);
  assert.match(remark.text, /injury/);
  assert.match(remark.text, /ghost takes position 6/);
});

test('rules for a player leaving', () => {
  const rule = newMatch(config({ fivePlayerRule: false }));
  begin(rule);
  assert.throws(() => rule.record('fivePlayers', { side: 'home', outId: ids(rule, 'home')[0] }), /not part of the rules/);
  const m = begin(newMatch());
  assert.throws(() => m.record('fivePlayers', { side: 'home', outId: 'nobody' }), DomainError);
  m.record('fivePlayers', { side: 'home', outId: ids(m, 'home')[1] });
  assert.throws(() => m.record('fivePlayers', { side: 'home', outId: ids(m, 'home')[0] }), /below five/);
  // no substitutions into the ghost's place, and the leaver cannot come back
  const leaver = [...m.state.out.home][0];
  const onCourt = ids(m, 'home')[0];
  assert.throws(() => m.record('sub', { side: 'home', outId: onCourt, inId: leaver }), /bench/);
  assert.throws(() => m.record('sub', { side: 'home', outId: GHOST_ID, inId: m.state.benchOf('home')[0].id }), /ghost/);
});

test('the captain on court leaving needs a new captain', () => {
  const m = newMatch();
  const captain = m.home.players[0];
  m.home.captainId = captain.id;
  begin(m);
  assert.throws(() => m.record('fivePlayers', { side: 'home', outId: captain.id }), /captain/);
  const other = ids(m, 'home').find((id) => id !== captain.id);
  m.record('fivePlayers', { side: 'home', outId: captain.id, gameCaptain: other });
  assert.equal(m.state.captainOnCourt('home'), other);
});

test('a player who left cannot start the next set, and undo brings everything back', () => {
  const m = begin(newMatch());
  const leaver = ids(m, 'home')[3];
  m.record('fivePlayers', { side: 'home', outId: leaver });
  m.undo();
  assert.equal(ids(m, 'home').includes(GHOST_ID), false);
  assert.equal(m.state.out.home.size, 0);
  m.record('fivePlayers', { side: 'home', outId: leaver });
  score(m, 'home', 25);
  m.record('confirmEnd');
  assert.throws(() => m.record('lineup', { lineups: { home: m.state.current.startLineups.home, away: m.away.defaultLineup() }, gameCaptains: {} }), /left the match/);
});
