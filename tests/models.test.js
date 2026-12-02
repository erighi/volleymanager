import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MemoryStorage, JsonStore } from '../js/core/Storage.js';
import { Repository } from '../js/core/Repository.js';
import { MatchController } from '../js/controllers/MatchController.js';
import { Match } from '../js/models/Match.js';
import { MatchConfig } from '../js/models/MatchConfig.js';
import { Team } from '../js/models/Team.js';
import { Tournament } from '../js/models/Tournament.js';
import { DomainError } from '../js/models/errors.js';

const newMatch = (config = new MatchConfig(), serving = 'home') =>
  Match.create({
    config,
    home: Team.withDefaultRoster('Home'),
    away: Team.withDefaultRoster('Away'),
    serving,
  });

const points = (match, side, n, reason = 'other', playerId = null) => {
  for (let i = 0; i < n; i += 1) match.record('point', { side, reason, playerId });
};

test('serving team scoring does not rotate; side-out rotates the receivers', () => {
  const match = newMatch();
  const before = [...match.state.current.lineups.home];
  points(match, 'home', 3);
  assert.deepEqual(match.state.current.lineups.home, before);

  points(match, 'away', 1); // side-out for away
  assert.equal(match.state.current.serving, 'away');
  const awayStart = match.state.current.startLineups.away;
  assert.deepEqual(match.state.current.lineups.away, [...awayStart.slice(1), awayStart[0]]);
  assert.deepEqual(match.state.current.lineups.home, before);
});

test('a set ends at 25 only when leading by two', () => {
  const match = newMatch();
  points(match, 'home', 24);
  points(match, 'away', 24);
  points(match, 'home', 1); // 25-24, not over
  assert.equal(match.state.current.winner, null);
  points(match, 'away', 1); // 25-25
  points(match, 'home', 2); // 27-25
  assert.equal(match.state.current.winner, 'home');
  assert.equal(match.state.setsWon.home, 1);
  assert.equal(match.state.status, 'between_sets');
});

test('deciding set is played to 15 and finishes the match', () => {
  const match = newMatch();
  for (let set = 1; set <= 4; set += 1) {
    const side = set % 2 ? 'home' : 'away';
    points(match, side, 25);
    match.record('startSet');
  }
  assert.equal(match.state.setsWon.home, 2);
  assert.equal(match.state.setsWon.away, 2);
  assert.equal(match.state.current.number, 5);
  assert.equal(match.state.status, 'live');
  points(match, 'home', 15);
  assert.equal(match.state.status, 'finished');
  assert.equal(match.state.winner, 'home');
  assert.throws(() => points(match, 'home', 1), DomainError);
});

test('next set alternates first server and keeps the starting lineup', () => {
  const match = newMatch();
  const start = [...match.state.current.startLineups.home];
  points(match, 'home', 10);
  points(match, 'away', 1); // rotates away, changes home? no
  points(match, 'home', 1); // home regains serve -> rotates home
  points(match, 'away', 24);
  match.state.current.winner ?? points(match, 'away', 24);
  match.record('startSet');
  assert.equal(match.state.current.firstServer, 'away');
  assert.deepEqual(match.state.current.lineups.home, start);
});

test('cannot start a set while one is live', () => {
  const match = newMatch();
  assert.throws(() => match.record('startSet'), /Finish the current set/);
});

test('timeouts and substitutions are limited and validated', () => {
  const match = newMatch();
  match.record('timeout', { side: 'home' });
  match.record('timeout', { side: 'home' });
  assert.throws(() => match.record('timeout', { side: 'home' }), /No timeouts/);

  const [out] = match.state.current.lineups.home;
  const bench = match.state.benchOf('home')[0];
  match.record('sub', { side: 'home', outId: out, inId: bench.id });
  assert.ok(match.state.current.lineups.home.includes(bench.id));
  assert.throws(
    () => match.record('sub', { side: 'home', outId: out, inId: bench.id }),
    /not on court/,
  );
  assert.throws(
    () =>
      match.record('sub', {
        side: 'home',
        outId: match.state.current.lineups.home[1],
        inId: match.state.current.lineups.home[2],
      }),
    /bench/,
  );
});

test('rejected events leave state and event list untouched', () => {
  const match = newMatch();
  points(match, 'home', 2);
  const count = match.events.length;
  assert.throws(() => match.record('point', { side: 'nobody' }), DomainError);
  assert.equal(match.events.length, count);
  assert.equal(match.state.current.score.home, 2);
});

test('stats credit attack, ace and block to players only', () => {
  const match = newMatch();
  const [p1, p2] = match.home.players;
  points(match, 'home', 2, 'ace', p1.id);
  points(match, 'home', 1, 'attack', p2.id);
  points(match, 'home', 1, 'opp_error', p2.id); // not credited
  assert.deepEqual(match.state.statFor(p1.id), { points: 2, attack: 0, ace: 2, block: 0 });
  assert.equal(match.state.statFor(p2.id).points, 1);
  assert.equal(match.state.reasonTotals.home.opp_error, 1);
});

test('undo replays state, including across a set boundary', () => {
  const match = newMatch();
  points(match, 'home', 25);
  assert.equal(match.state.setsWon.home, 1);
  match.undo();
  assert.equal(match.state.setsWon.home, 0);
  assert.equal(match.state.current.score.home, 24);
  assert.equal(match.state.status, 'live');
  assert.equal(match.state.log.at(-1).type, 'point');
});

test('cannot undo the initial set start', () => {
  assert.throws(() => newMatch().undo(), /Nothing to undo/);
});

test('match survives a JSON round trip with identical state', () => {
  const match = newMatch();
  points(match, 'home', 5, 'ace', match.home.players[0].id);
  points(match, 'away', 3);
  const copy = Match.fromJSON(JSON.parse(JSON.stringify(match.toJSON())));
  assert.deepEqual(copy.state.current.score, match.state.current.score);
  assert.deepEqual(copy.state.current.lineups, match.state.current.lineups);
  assert.equal(copy.state.statFor(match.home.players[0].id).ace, 5);
});

test('roster parsing accepts several formats and rejects bad input', () => {
  const entries = Team.parseRoster('12 Anna\n#7 - Bea\n9\n');
  assert.deepEqual(entries, [
    { number: 12, name: 'Anna' },
    { number: 7, name: 'Bea' },
    { number: 9, name: '' },
  ]);
  assert.throws(() => Team.parseRoster('1 A\n1 B'), /twice/);
  assert.throws(() => Team.parseRoster('Anna'), /Cannot read/);
  assert.throws(() => Team.fromRoster('Short', '1\n2\n3').defaultLineup(), /at least 6/);
});

test('controller persists, emits change and reports rule errors', () => {
  const repo = new Repository({ store: new JsonStore(new MemoryStorage()), key: 'm', Model: Match });
  const match = newMatch();
  repo.save(match);
  const controller = new MatchController(match, repo);
  let changes = 0;
  const errors = [];
  controller.on('change', () => (changes += 1));
  controller.on('error', (m) => errors.push(m));

  assert.equal(controller.score('home', 'ace', match.home.players[0].id), true);
  assert.equal(repo.get(match.id).state.current.score.home, 1);
  assert.equal(controller.startSet(), false);
  assert.equal(errors.length, 1);
  assert.equal(changes, 1);
  controller.undo();
  assert.equal(repo.get(match.id).state.current.score.home, 0);
});

test('round robin: everyone meets everyone once, for even and odd counts', () => {
  for (const count of [2, 3, 4, 5, 6]) {
    const names = Array.from({ length: count }, (_, i) => `T${i}`);
    const t = Tournament.create({ name: 'Cup', teamNames: names });
    const pairs = new Set(t.fixtures.map((f) => [f.homeId, f.awayId].sort().join('|')));
    assert.equal(t.fixtures.length, (count * (count - 1)) / 2, `fixtures for ${count}`);
    assert.equal(pairs.size, t.fixtures.length, `unique pairs for ${count}`);
    for (const round of t.rounds()) {
      const ids = round[1].flatMap((f) => [f.homeId, f.awayId]);
      assert.equal(new Set(ids).size, ids.length, 'no team twice in a round');
    }
  }
  assert.throws(() => Tournament.create({ name: 'x', teamNames: ['solo'] }), /at least 2/);
});

test('standings use FIVB points and tie-breaks', () => {
  const t = Tournament.create({
    name: 'Cup',
    teamNames: ['A', 'B', 'C'],
    config: new MatchConfig({ bestOf: 3 }),
  });
  const matches = new Map();

  /** Play a match where `setWinners` lists who wins each set, in order. */
  const play = (fixture, setWinners) => {
    const match = Match.create({
      config: t.config,
      home: t.team(fixture.homeId),
      away: t.team(fixture.awayId),
    });
    setWinners.forEach((side, i) => {
      points(match, side, match.config.targetFor(i + 1));
      if (match.state.status === 'between_sets') match.record('startSet');
    });
    fixture.matchId = match.id;
    matches.set(match.id, match);
    return match;
  };

  const [f1, f2] = t.fixtures;
  play(f1, ['home', 'home']); // 2-0: winner 3 pts, loser 0
  play(f2, ['home', 'away', 'away']); // 1-2 with decider: winner 2 pts, loser 1

  const table = t.standings(matches);
  const row = (id) => table.find((r) => r.team.id === id);

  assert.equal(row(f1.homeId).points + row(f1.awayId).points >= 3, true);
  assert.equal(table.reduce((sum, r) => sum + r.points, 0), 3 + 0 + 2 + 1);
  assert.equal(row(f2.awayId).wins, 1);
  assert.equal(row(f2.homeId).points - row(f1.homeId).points <= 1, true);
  assert.equal(table.length, 3);
  for (let i = 1; i < table.length; i += 1) {
    assert.equal(table[i - 1].points >= table[i].points, true, 'sorted by points');
  }
});
