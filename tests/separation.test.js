import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MatchController } from '../js/controllers/MatchController.js';
import { JsonStore, MemoryStorage } from '../js/core/Storage.js';
import { Match } from '../js/models/Match.js';
import { MatchConfig } from '../js/models/MatchConfig.js';
import { MatchLibrary } from '../js/models/MatchLibrary.js';
import { Team } from '../js/models/Team.js';
import { DomainError } from '../js/models/errors.js';
import { upcomingRotations } from '../js/models/rotation.js';
import { begin } from './helpers.js';

const ROLES = ['scorer', 'coach'];
const setup = () => {
  const store = new JsonStore(new MemoryStorage());
  const library = new MatchLibrary({ store, roles: ROLES });
  return { store, library, scorer: library.forRole('scorer'), coach: library.forRole('coach') };
};
const newMatch = (role, config = new MatchConfig(), serving = 'home') =>
  begin(
    Match.create({
      config,
      home: Team.fromRoster('Falcons', '1 A\n2 B\n3 C\n4 D\n5 E\n6 F\n7 G\n8 H'),
      away: Team.fromRoster('Wolves', '11 K\n12 L\n13 M\n14 N\n15 O\n16 P\n17 Q'),
      role,
    }),
    serving,
  );

// ---- shared info, separate records -------------------------------------------

test('a match created by one role is visible to the other with the same setup but no data', () => {
  const { scorer, coach } = setup();
  const created = newMatch('scorer', new MatchConfig({ name: 'SADVA', bestOf: 3, setPoints: 21, setCap: 23 }), 'away');
  scorer.create(created);
  for (let i = 0; i < 5; i += 1) created.record('point', { side: 'home' });
  scorer.save(created);

  const seen = coach.get(created.id);
  assert.equal(seen.title, 'Falcons vs Wolves');
  assert.equal(seen.config.name, 'SADVA');
  assert.equal(seen.config.setCap, 23);
  assert.equal(seen.home.players.length, 8);
  assert.equal(seen.state.phase, 'toss', 'the coach starts at the toss: neither the scorer\'s toss nor points are shared');
  assert.equal(seen.state.current, null);
  assert.equal(scorer.get(created.id).state.current.score.home, 5);
});

test('each role records independently and neither changes the other', () => {
  const { scorer, coach } = setup();
  const m = newMatch('scorer');
  scorer.create(m);

  const coachCopy = begin(coach.get(m.id)); // the coach goes through toss and lineup on their own
  const playerId = coachCopy.home.players[0].id;
  coachCopy.record('scout', { side: 'home', playerId, skill: 'serve', grade: 3 });
  coachCopy.record('point', { side: 'away' });
  coachCopy.record('point', { side: 'away' });
  coach.save(coachCopy);

  const scorerAgain = scorer.get(m.id);
  assert.deepEqual(scorerAgain.state.current.score, { home: 0, away: 0 });
  assert.equal(scorerAgain.state.scouting.length, 0);
  assert.equal(scorerAgain.state.log.length, 2, 'only the scorer\'s own toss and set start');

  scorerAgain.record('point', { side: 'home' });
  scorer.save(scorerAgain);
  const coachAgain = coach.get(m.id);
  assert.deepEqual(coachAgain.state.current.score, { home: 0, away: 2 }, 'coach tally is untouched by the scorer');
  assert.equal(coachAgain.state.scouting.length, 1);
});

test('change events are role-aware: a role is not woken by the other role\'s writes', () => {
  const { scorer, coach } = setup();
  const m = newMatch('scorer');
  scorer.create(m);
  let scorerEvents = 0;
  scorer.on('change', () => (scorerEvents += 1));
  const c = begin(coach.get(m.id));
  c.record('point', { side: 'home' });
  coach.save(c);
  assert.equal(scorerEvents, 0);
  scorer.save(m);
  assert.equal(scorerEvents, 1);
});

test('deleting a match removes it for every role', () => {
  const { library, scorer, coach } = setup();
  const m = newMatch('scorer');
  scorer.create(m);
  coach.save(coach.get(m.id));
  coach.remove(m.id);
  assert.equal(scorer.get(m.id), null);
  assert.equal(coach.get(m.id), null);
  assert.deepEqual(library.infos(), []);
  assert.deepEqual(library.store.read('vk.records.coach'), {});
});

test('the coach\'s chosen team is private to the coach record and survives a reload', () => {
  const { store, scorer, coach } = setup();
  const m = newMatch('scorer');
  scorer.create(m);
  const c = coach.get(m.id);
  assert.equal(c.mySide, 'home', 'defaults to home');
  const controller = new MatchController(c, coach);
  assert.equal(controller.setMySide('away'), true);
  assert.equal(controller.setMySide('nope'), false);

  const reopened = new MatchLibrary({ store, roles: ROLES }).forRole('coach').get(m.id);
  assert.equal(reopened.mySide, 'away');
  assert.equal(scorer.get(m.id).mySide, 'home');
});

test('matches saved by the earlier single-record version are migrated to the scorer record', () => {
  const store = new JsonStore(new MemoryStorage());
  const legacy = newMatch(null);
  legacy.record('point', { side: 'home' });
  store.write('vk.matches', [legacy.toJSON()]);
  const library = new MatchLibrary({ store, roles: ROLES });
  assert.equal(library.forRole('scorer').get(legacy.id).state.current.score.home, 1);
  assert.equal(library.forRole('coach').get(legacy.id).state.phase, 'toss', 'the coach has not started yet');
  assert.equal('events' in library.infos()[0], false, 'shared info no longer carries events');
});

// ---- scouting ------------------------------------------------------------------

test('scouting marks are validated, aggregated per player, team and set, and never change the score', () => {
  const m = newMatch('coach');
  const [a, b] = m.home.players;
  const opp = m.away.players[0];
  m.record('scout', { side: 'home', playerId: a.id, skill: 'serve', level: 2 });
  m.record('scout', { side: 'home', playerId: a.id, skill: 'serve', level: -1 });
  m.record('scout', { side: 'home', playerId: b.id, skill: 'receive', level: 1 });
  m.record('scout', { side: 'away', playerId: opp.id, skill: 'attack', level: -2 });

  assert.deepEqual(m.state.current.score, { home: 0, away: 0 });
  assert.deepEqual(m.state.scoutOf(a.id).serve, { count: 2, sum: 1 });
  assert.equal(m.state.scoutCount(a.id), 2);
  assert.deepEqual(m.state.scoutTeam('home').receive, { count: 1, sum: 1 });
  assert.deepEqual(m.state.scoutTeam('away').attack, { count: 1, sum: -2 });
  assert.match(m.state.log.at(-1).text, /Wolves: Attack -- \(Failure\) · #11 K/);

  const bad = (payload, pattern) =>
    assert.throws(() => m.record('scout', payload), (e) => e instanceof DomainError && pattern.test(e.message));
  bad({ side: 'home', playerId: opp.id, skill: 'serve', level: 1 }, /not on this team/);
  bad({ side: 'home', playerId: a.id, skill: 'dance', level: 1 }, /Unknown skill/);
  bad({ side: 'home', playerId: a.id, skill: 'serve', level: 3 }, /level/);
  bad({ side: 'home', playerId: a.id, skill: 'serve', level: -3 }, /level/);
  bad({ side: 'home', playerId: a.id, skill: 'serve', level: 1.5 }, /level/);
  bad({ side: 'home', playerId: a.id, skill: 'serve' }, /level/);
  bad({ side: 'both', playerId: a.id, skill: 'serve', level: 1 }, /Unknown side/);
  assert.equal(m.state.scouting.length, 4, 'rejected marks leave no trace');

  // per set
  for (let i = 0; i < 25; i += 1) m.record('point', { side: 'home' });
  m.record('startSet'); // set 2: no toss needed
  m.record('scout', { side: 'home', playerId: a.id, skill: 'serve', level: 1 });
  assert.deepEqual(m.state.scoutOf(a.id, { set: 1 }).serve, { count: 2, sum: 1 });
  assert.deepEqual(m.state.scoutOf(a.id, { set: 2 }).serve, { count: 1, sum: 1 });
  assert.deepEqual(m.state.scoutTeam('home', { set: 2 }).serve, { count: 1, sum: 1 });

  m.undo();
  assert.equal(m.state.scouting.length, 4, 'undo removes the last mark');
});

test('a note can be tied to a player', () => {
  const m = newMatch('coach');
  const opp = m.away.players[2];
  m.record('note', { text: 'Hits cross-court', side: 'away', playerId: opp.id });
  m.record('note', { text: 'Slow start' });
  assert.equal(m.state.log.at(-2).text, 'Note (Wolves #13 M): Hits cross-court');
  assert.equal(m.state.log.at(-2).side, 'away');
  assert.equal(m.state.log.at(-1).text, 'Note: Slow start');
});

// ---- planned substitutions -------------------------------------------------------

test('planned substitutions queue, cancel and execute with one tap', () => {
  const m = newMatch('coach');
  const onCourt = m.state.current.lineups.home;
  const bench = m.state.benchOf('home');
  m.record('planSub', { side: 'home', outId: onCourt[0], inId: bench[0].id });
  m.record('planSub', { side: 'home', outId: onCourt[1], inId: bench[1].id });
  assert.equal(m.state.plans.home.length, 2);
  assert.throws(() => m.record('planSub', { side: 'home', outId: onCourt[0], inId: bench[0].id }), /already planned/);
  assert.throws(() => m.record('planSub', { side: 'home', outId: onCourt[0], inId: onCourt[0] }), /two different/);

  const [first, second] = m.state.plans.home;
  m.record('dropPlan', { side: 'home', planId: second.id });
  assert.deepEqual(m.state.plans.home.map((p) => p.id), [first.id]);
  assert.throws(() => m.record('dropPlan', { side: 'home', planId: second.id }), /no longer exists/);

  m.record('sub', { side: 'home', outId: first.outId, inId: first.inId, planId: first.id });
  assert.equal(m.state.plans.home.length, 0, 'executing a plan removes it');
  assert.ok(m.state.current.lineups.home.includes(bench[0].id));
  assert.equal(m.state.current.subs.home, 1);

  m.undo();
  assert.equal(m.state.plans.home.length, 1, 'undo restores the plan');
});

test('a plan that no longer fits fails when executed and stays queued', () => {
  const m = newMatch('coach');
  const onCourt = m.state.current.lineups.home;
  const bench = m.state.benchOf('home');
  m.record('planSub', { side: 'home', outId: onCourt[0], inId: bench[0].id });
  m.record('sub', { side: 'home', outId: onCourt[0], inId: bench[1].id }); // someone else came on
  const plan = m.state.plans.home[0];
  assert.throws(() => m.record('sub', { side: 'home', outId: plan.outId, inId: plan.inId, planId: plan.id }), /not on court/);
  assert.equal(m.state.plans.home.length, 1);
});

// ---- rotation ----------------------------------------------------------------------

test('upcoming rotations walk all six positions and match what the engine does', () => {
  const m = newMatch('coach', new MatchConfig(), 'away');
  const start = [...m.state.current.lineups.home];
  const rotations = upcomingRotations(start);
  assert.equal(rotations.length, 6);
  assert.deepEqual(rotations[0], start);
  assert.equal(new Set(rotations.map((r) => r.join())).size, 6);

  m.record('point', { side: 'home' }); // home wins the rally on away's serve: side-out, rotate once
  assert.equal(m.state.current.rotations.home, 1);
  assert.deepEqual(m.state.current.lineups.home, rotations[1]);
  m.record('point', { side: 'home' }); // serving team scores: no rotation
  assert.equal(m.state.current.rotations.home, 1);
});

test('marks saved with the old four grades still replay, on the new scale', () => {
  const m = newMatch('coach');
  const a = m.home.players[0];
  for (const grade of [0, 1, 2, 3]) m.record('scout', { side: 'home', playerId: a.id, skill: 'serve', grade });
  assert.deepEqual(m.state.scouting.map((x) => x.level), [-2, -1, 1, 2]);
  assert.throws(() => m.record('scout', { side: 'home', playerId: a.id, skill: 'serve', grade: 4 }), /Grade/);
});

test('the serve of a rally is scouted once; a point starts a new rally', () => {
  const m = newMatch('coach');
  const server = m.state.current.serving;
  const id = m.state.current.lineups[server][0];
  assert.equal(m.state.serveScouted, false);
  m.record('scout', { side: server, playerId: id, skill: 'serve', level: 1 });
  assert.equal(m.state.serveScouted, true);
  m.record('point', { side: server });
  assert.equal(m.state.serveScouted, false);
  m.record('scout', { side: server, playerId: m.state.current.lineups[server][0], skill: 'serve', level: 0 });
  m.undo();
  assert.equal(m.state.serveScouted, false);
});

test('the scouting level is remembered and validated', async () => {
  const { ScoutingMode } = await import('../js/models/ScoutingMode.js');
  const store = new JsonStore(new MemoryStorage());
  const mode = new ScoutingMode(store);
  assert.equal(mode.id, 'basic');
  assert.equal(mode.scoutsServe, false);
  mode.id = 'serve';
  assert.deepEqual([new ScoutingMode(store).scoutsServe, new ScoutingMode(store).scoutsRally], [true, false]);
  mode.id = 'full';
  assert.equal(mode.scoutsRally, true);
  assert.throws(() => (mode.id = 'everything'));
});
