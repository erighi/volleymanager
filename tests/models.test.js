import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MemoryStorage, JsonStore } from '../js/core/Storage.js';
import { Repository } from '../js/core/Repository.js';
import { MatchController } from '../js/controllers/MatchController.js';
import { Match } from '../js/models/Match.js';
import { MatchConfig } from '../js/models/MatchConfig.js';
import { MatchDetails } from '../js/models/MatchDetails.js';
import { Team } from '../js/models/Team.js';
import { Tournament } from '../js/models/Tournament.js';
import { DomainError } from '../js/models/errors.js';
import { OPEN_MATCH } from '../js/models/presets.js';
import { advance, begin } from './helpers.js';

const newMatch = (config = new MatchConfig(), serving = 'home') =>
  begin(
    Match.create({
      config,
      home: Team.withDefaultRoster('Home'),
      away: Team.withDefaultRoster('Away'),
    }),
    serving,
  );

const points = (match, side, n) => {
  for (let i = 0; i < n; i += 1) match.record('point', { side });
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
    advance(match);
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
  advance(match);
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

test('a substitute remembers who they replaced', () => {
  const match = newMatch();
  const [starter] = match.state.current.lineups.home;
  const [b1] = match.state.benchOf('home');
  match.record('sub', { side: 'home', outId: starter, inId: b1.id });
  assert.equal(match.state.current.replacing.home[b1.id], starter);
  match.record('sub', { side: 'home', outId: b1.id, inId: starter });
  assert.deepEqual(match.state.current.replacing.home, {});
});

test('swapped players can only swap back with each other', () => {
  const match = newMatch();
  const [starter, other] = match.state.current.lineups.home;
  const [b1, b2] = match.state.benchOf('home');
  match.record('sub', { side: 'home', outId: starter, inId: b1.id });

  // the substitute can only be replaced by the player they swapped with
  assert.throws(() => match.record('sub', { side: 'home', outId: b1.id, inId: b2.id }), /can only be replaced by/);
  assert.deepEqual(match.state.subOptions('home', b1.id).map((p) => p.id), [starter]);

  // the player who went out can only come back for their replacement
  assert.throws(() => match.record('sub', { side: 'home', outId: other, inId: starter }), /can only return for/);
  assert.ok(!match.state.subOptions('home', other).some((p) => p.id === starter));
  assert.ok(match.state.subOptions('home', other).some((p) => p.id === b2.id));

  match.record('sub', { side: 'home', outId: b1.id, inId: starter });
});

test('once a pair has swapped and swapped back, neither can be substituted again this set', () => {
  const match = newMatch();
  const [starter, other] = match.state.current.lineups.home;
  const [b1, b2] = match.state.benchOf('home');
  match.record('sub', { side: 'home', outId: starter, inId: b1.id });
  match.record('sub', { side: 'home', outId: b1.id, inId: starter });

  assert.throws(() => match.record('sub', { side: 'home', outId: starter, inId: b2.id }), /cannot be substituted again/);
  assert.throws(() => match.record('sub', { side: 'home', outId: other, inId: b1.id }), /cannot be substituted again/);
  assert.deepEqual(match.state.subOptions('home', starter), []);
  assert.ok(!match.state.subOptions('home', other).some((p) => p.id === b1.id));
  assert.throws(() => match.record('planSub', { side: 'home', outId: other, inId: b1.id }), /already been swapped/);
  assert.equal(match.state.isLocked('home', b1.id), true);

  // another player can still go through a swap, and the lock ends with the set
  match.record('sub', { side: 'home', outId: other, inId: b2.id });
  assert.equal(match.state.isLocked('home', b2.id), false);
});

test('a finished set has a recap: runs, leads, lead changes and what was used', () => {
  const match = newMatch();
  points(match, 'away', 2);
  points(match, 'home', 4);
  points(match, 'away', 1);
  match.record('timeout', { side: 'home' });
  points(match, 'home', 21);
  const recap = match.state.setRecap(1);
  assert.equal(recap.winner, 'home');
  assert.deepEqual(recap.longestRun, { home: 21, away: 2 });
  assert.equal(recap.biggestLead.home > 20, true);
  assert.equal(recap.biggestLead.away, 2);
  assert.equal(recap.leadChanges, 1);
  assert.deepEqual(recap.timeouts, { home: 1, away: 0 });
  assert.equal(match.state.setRecap(9), null);
  // the set ends at the last point, and that moment is recorded
  const last = match.events.at(-1);
  assert.equal(recap.endedAt, last.t);
  assert.ok(recap.startedAt <= recap.endedAt);
  assert.equal(match.state.log.at(-1).t, last.t);
});

test('a saved match that breaks a later rule still loads: stored events are replayed, not re-judged', () => {
  const match = newMatch();
  const [starter] = match.state.current.lineups.home;
  const [b1, b2] = match.state.benchOf('home');
  match.record('sub', { side: 'home', outId: starter, inId: b1.id });
  // an older version allowed this second substitution; today it breaks the pairing rule
  const saved = match.toJSON();
  saved.events.push({ id: 'old-1', t: Date.now(), type: 'sub', side: 'home', outId: b1.id, inId: b2.id });
  const reloaded = Match.fromJSON(saved);
  assert.doesNotThrow(() => reloaded.state);
  assert.doesNotThrow(() => reloaded.summary());
  assert.equal(reloaded.state.skipped.length, 1);
});

test('only the serving team, and its serving player, can score an ace', () => {
  const match = newMatch();
  const serving = match.state.current.serving;
  const receiver = serving === 'home' ? 'away' : 'home';
  const [server, other] = match.state.current.lineups[serving];
  assert.throws(() => match.record('point', { side: receiver, reason: 'ace' }), /serving team/);
  assert.throws(() => match.record('point', { side: serving, reason: 'ace', playerId: other }), /serving player/);
  match.record('point', { side: serving, reason: 'ace', playerId: server });
  assert.equal(match.state.statFor(server).ace, 1);

  // an ace stored by an older version for the wrong team keeps its point, minus the detail
  const saved = match.toJSON();
  saved.events.push({ id: 'old-ace', t: Date.now(), type: 'point', side: receiver, reason: 'ace' });
  const reloaded = Match.fromJSON(saved);
  assert.equal(reloaded.state.current.score[receiver], 1);
  assert.equal(reloaded.state.skipped.length, 0);
});

test('a roster is up to 12 players plus 2 liberos', () => {
  const make = (players, liberos) => [
    ...Array.from({ length: players }, (_, i) => ({ number: i + 1, name: `P${i + 1}`, position: 'H', captain: i === 0 })),
    ...Array.from({ length: liberos }, (_, i) => ({ number: 50 + i, name: `L${i + 1}`, position: 'L', captain: false })),
  ];
  const ok = (players, liberos) => {
    const entries = make(players, liberos);
    Team.checkRoster(entries);
    Team.checkCoachRoster(entries);
  };
  assert.doesNotThrow(() => ok(12, 2));
  assert.throws(() => ok(13, 0), /at most 12 players plus 2 liberos/);
  assert.throws(() => ok(12, 3), /at most 12 players plus 2 liberos/);
  assert.throws(() => Team.checkCoachRoster(make(6, 3)), /at most 2 liberos/);
  assert.throws(() => ok(13, 2), /at most 12 players plus 2 liberos/);
  assert.throws(() => Team.checkMatchRoster(make(13, 1)), /at most 12 players/);
});

test('a libero cannot start a set', () => {
  const players = Array.from({ length: 8 }, (_, i) => ({ number: i + 1, name: `P${i + 1}`, position: i === 2 ? 'L' : 'H' }));
  const team = new Team({ name: 'T', players });
  const libero = team.players[2];
  const lineup = team.defaultLineup();
  assert.equal(lineup.length, 6);
  assert.ok(!lineup.includes(libero.id), 'the default lineup skips the libero');
  assert.throws(() => team.checkLineup([libero.id, ...lineup.slice(1)]), /libero and cannot be in the starting lineup/);
  assert.doesNotThrow(() => team.checkLineup(lineup));
  const entries = (n, l) => [
    ...Array.from({ length: n }, (_, i) => ({ number: i + 1, name: '', position: 'H', captain: i === 0 })),
    ...Array.from({ length: l }, (_, i) => ({ number: 50 + i, name: '', position: 'L', captain: false })),
  ];
  assert.throws(() => Team.checkCoachRoster(entries(5, 2)), /at least 6 players besides the liberos/);
  assert.doesNotThrow(() => Team.checkCoachRoster(entries(6, 2)));
});

test('a team formation is noted, carries over between sets and can change mid-set', () => {
  const match = newMatch();
  assert.equal(match.state.formation.home, 'none');
  match.record('formation', { side: 'home', formation: '6-2' });
  assert.equal(match.state.formation.home, '6-2');
  assert.equal(match.state.current.formations.home, '6-2');
  match.record('formation', { side: 'home', formation: '5-1' });
  assert.equal(match.state.current.formations.home, '5-1');
  assert.throws(() => match.record('formation', { side: 'home', formation: '3-3' }), /Unknown formation/);
  assert.equal(match.state.formation.away, 'none');
  points(match, 'home', 25);
  assert.equal(match.state.formation.home, '5-1', 'carries over to the next set');
  assert.equal(match.state.current.formations.home, '5-1', 'what the finished set played is kept');
});

test('a lineup is suggested from the positions and the formation', () => {
  const make = (codes) => new Team({ name: 'T', players: codes.map((position, i) => ({ number: i + 1, name: `P${i + 1}`, position })) });
  const roles = (team, result) => result.lineup.map((id) => team.player(id).position);
  const team = make(['H', 'S', 'M', 'O', 'H', 'M', 'L', 'S', 'H']);
  const five = team.suggestLineup('5-1');
  assert.deepEqual(roles(team, five), ['S', 'H', 'M', 'O', 'H', 'M']);
  assert.deepEqual(five.notes, []);
  assert.equal(five.lineup[0], team.players[1].id, 'the first setter in the roster');
  const six = team.suggestLineup('6-2');
  assert.deepEqual(roles(team, six), ['S', 'H', 'M', 'S', 'H', 'M']);
  assert.equal(new Set(six.lineup).size, 6);
  assert.ok(![...five.lineup, ...six.lineup].includes(team.players[6].id), 'never the libero');
  assert.equal(team.suggestLineup('none'), null);
  // short of a setter: someone fills in and the notes say so
  const noSecond = make(['S', 'H', 'H', 'M', 'M', 'O', 'H']).suggestLineup('6-2');
  assert.equal(noSecond.lineup.length, 6);
  assert.match(noSecond.notes.join(' '), /No setter left/);
});

test('rejected events leave state and event list untouched', () => {
  const match = newMatch();
  points(match, 'home', 2);
  const count = match.events.length;
  assert.throws(() => match.record('point', { side: 'nobody' }), DomainError);
  assert.equal(match.events.length, count);
  assert.equal(match.state.current.score.home, 2);
});

test('the scorer records a point as only the side; the coach adds how and who', () => {
  const match = newMatch();
  points(match, 'home', 2);
  assert.deepEqual(Object.keys(match.events.filter((e) => e.type === 'point')[0]).filter((k) => k !== 'id' && k !== 't'), ['type', 'side']);
  assert.equal(match.state.log.at(-1).text, 'Home scores');
  const [p1, p2] = match.home.players;
  const [q1] = match.away.players;
  match.record('point', { side: 'home', reason: 'ace', playerId: p1.id });
  match.record('point', { side: 'home', reason: 'attack', playerId: p2.id });
  match.record('point', { side: 'home', reason: 'block' }); // no player named
  match.record('point', { side: 'away', reason: 'error', playerId: p1.id }); // home's p1 made the error
  match.record('point', { side: 'away', reason: 'attack', playerId: q1.id });
  assert.deepEqual(match.state.statFor(p1.id), { points: 1, attack: 0, ace: 1, block: 0, errors: 1 });
  assert.deepEqual(match.state.statFor(p2.id), { points: 1, attack: 1, ace: 0, block: 0, errors: 0 });
  assert.equal(match.state.statFor(q1.id).attack, 1);
  assert.deepEqual(match.state.reasonTotals.home, { other: 2, ace: 1, attack: 1, block: 1 });
  assert.deepEqual(match.state.reasonTotals.away, { error: 1, attack: 1 });
  assert.match(match.state.log.at(-3).text, /Home: Block|Away: Error by the other team/);
  assert.equal(match.state.current.score.home, 5);
});

test('point types and players are validated', () => {
  const match = newMatch();
  const [p1] = match.home.players;
  const [q1] = match.away.players;
  assert.throws(() => match.record('point', { side: 'home', reason: 'magic' }), /Unknown point type/);
  assert.throws(() => match.record('point', { side: 'home', reason: 'attack', playerId: q1.id }), /not on the right team/);
  assert.throws(() => match.record('point', { side: 'home', reason: 'opp_error', playerId: p1.id }), DomainError);
  assert.throws(() => match.record('point', { side: 'home', reason: 'other', playerId: p1.id }), /does not name a player/);
  assert.equal(match.state.current.score.home, 0, 'a rejected point changes nothing');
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

test('undo walks back through the phases, down to a match with no events', () => {
  const match = newMatch();
  assert.equal(match.state.phase, 'set');
  match.undo(); // the lineup
  assert.equal(match.state.phase, 'lineup');
  match.undo(); // the toss
  assert.equal(match.state.phase, 'toss');
  assert.throws(() => match.undo(), /Nothing to undo/);
});

test('match survives a JSON round trip with identical state', () => {
  const match = newMatch();
  points(match, 'home', 5);
  points(match, 'away', 3);
  const copy = Match.fromJSON(JSON.parse(JSON.stringify(match.toJSON())));
  assert.deepEqual(copy.state.current.score, match.state.current.score);
  assert.deepEqual(copy.state.current.lineups, match.state.current.lineups);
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

  assert.equal(controller.score('home'), true);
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

test('custom matches: only the chosen pairings become fixtures', () => {
  const t = Tournament.create({
    name: 'Cup',
    teamNames: ['A', 'B', 'C', 'D'],
    matchups: [[0, 1], [2, 3], [0, 1]], // a rematch is allowed
  });
  assert.equal(t.format, 'custom');
  assert.equal(t.fixtures.length, 3);
  assert.deepEqual(
    t.fixtures.map((f) => [t.team(f.homeId).name, t.team(f.awayId).name]),
    [['A', 'B'], ['C', 'D'], ['A', 'B']],
  );
  const copy = Tournament.fromJSON(JSON.parse(JSON.stringify(t)));
  assert.equal(copy.format, 'custom');
  assert.equal(copy.fixtures.length, 3);
});

test('tournament creation rejects bad teams and bad matches', () => {
  const make = (extra, names = ['A', 'B', 'C']) => () =>
    Tournament.create({ name: 'x', teamNames: names, ...extra });
  assert.throws(make({}, ['A', 'a', 'B']), /Two teams are called/);
  assert.throws(make({ matchups: [] }), /at least one match/);
  assert.throws(make({ matchups: [[1, 1]] }), /cannot play itself/);
  assert.throws(make({ matchups: [[0, 5]] }), /pick two teams/);
  assert.throws(make({ matchups: [[0, null]] }), /pick two teams/);
});

test('roundRobinPairs is index based and matches what a tournament generates', () => {
  assert.equal(Tournament.roundRobinPairs(5).length, 10);
  const t = Tournament.create({ name: 'x', teamNames: ['A', 'B', 'C', 'D'] });
  const pairs = Tournament.roundRobinPairs(4);
  assert.deepEqual(
    t.fixtures.map((f) => [t.teams.findIndex((x) => x.id === f.homeId), t.teams.findIndex((x) => x.id === f.awayId), f.round]),
    pairs.map((p) => [p.home, p.away, p.round]),
  );
  assert.equal(t.format, 'round-robin');
});

test('standings use FIVB points and tie-breaks', () => {
  const squad = (name) => Team.fromRoster(name, '1 a\n2 b\n3 c\n4 d\n5 e\n6 f');
  const t = Tournament.create({
    name: 'Cup',
    teamNames: ['A', 'B', 'C'],
    config: new MatchConfig({ bestOf: 3 }),
    sources: new Map(['A', 'B', 'C'].map((n) => [n, squad(n)])),
  });
  const matches = new Map();

  /** Play a match where `setWinners` lists who wins each set, in order. */
  const play = (fixture, setWinners) => {
    const match = begin(
      Match.create({ config: t.config, home: t.team(fixture.homeId), away: t.team(fixture.awayId) }),
    );
    setWinners.forEach((side, i) => {
      points(match, side, match.config.targetFor(i + 1));
      if (match.state.status === 'between_sets') advance(match);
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

test('team library: rosters are validated and copied, not shared', () => {
  const ok = Array.from({ length: 6 }, (_, i) => ({ number: i + 1, name: `P${i}` }));
  assert.doesNotThrow(() => Team.checkRoster(ok));
  assert.throws(() => Team.checkRoster(ok.slice(0, 5)), /at least 6/);
  assert.throws(() => Team.checkRoster([...ok.slice(0, 5), { number: 1, name: 'dup' }]), /used twice/);
  assert.throws(() => Team.checkRoster([...ok.slice(0, 5), { number: 100, name: '' }]), /1 to 99/);
  assert.throws(() => Team.checkRoster([...ok.slice(0, 5), { number: NaN, name: '' }]), /1 to 99/);
  assert.throws(() => Team.checkRoster([...ok.slice(0, 5), { number: 0, name: '' }]), /1 to 99/);

  const lib = Team.fromRoster('Lions', ok.map((e) => `${e.number} ${e.name}`).join('\n'));
  const t = Tournament.create({
    name: 'Cup',
    teamNames: ['Lions', 'Tigers'],
    sources: new Map([['Lions', lib]]),
  });
  const lions = t.teams.find((x) => x.name === 'Lions');
  assert.equal(lions.players.length, 6, 'uses the library roster');
  assert.equal(lions.players[0].id, lib.players[0].id, 'players stay recognisable');
  assert.notEqual(lions.id, lib.id, 'the match/tournament team is its own team');
  assert.equal(lions.sourceId, lib.id, 'and remembers its library team');
  assert.equal(t.teams.find((x) => x.name === 'Tigers').players.length, 0, 'others start with an empty roster: no filler players');
  lib.setRoster([{ number: 1, name: 'changed' }, ...ok.slice(1)]);
  assert.equal(lions.players[0].name, 'P0', 'later library edits do not touch the tournament');
});

test('a match roster can differ from the saved team and the link survives storage', () => {
  const lib = Team.fromRoster('Lions', '1 A\n2 B\n3 C\n4 D\n5 E\n6 F\n7 G');
  const mine = lib.snapshot();
  mine.setRoster([{ number: 1, name: 'A' }, { number: 2, name: 'B' }, { number: 3, name: 'C' },
    { number: 4, name: 'D' }, { number: 5, name: 'E' }, { number: 17, name: 'F' }]); // G absent, F wears 17
  assert.equal(lib.players.length, 7, 'saved team untouched');
  assert.equal(mine.players.length, 6);
  assert.notEqual(mine.players.at(-1).id, lib.players[5].id, 'a new shirt number is a new roster entry');
  assert.equal(mine.players[0].id, lib.players[0].id);
  const again = Team.fromJSON(JSON.parse(JSON.stringify(mine)));
  assert.equal(again.sourceId, lib.id);
  assert.equal('sourceId' in lib.toJSON(), false, 'library teams carry no link');
  assert.equal(mine.snapshot().sourceId, lib.id, 'a snapshot of a snapshot still points at the library team');
});

test('match details: validated, shared info, survive storage and old data', () => {
  const details = new MatchDetails({
    date: '2026-12-05T14:30',
    venue: ' Sports Hall ',
    refereeName: 'J. Smith',
    refereeTeam: 'North Officials',
  });
  assert.equal(details.venue, 'Sports Hall');
  assert.equal(details.refereeLabel, 'J. Smith (North Officials)');
  assert.match(details.line, /Sports Hall/);
  assert.throws(() => new MatchDetails({ date: 'tomorrow' }), /valid date/);
  assert.equal(new MatchDetails({ refereeTeam: 'Crew B' }).refereeLabel, 'Crew B');
  assert.equal(new MatchDetails().isEmpty, true);
  assert.match(MatchDetails.nowLocal(new Date(2026, 0, 2, 3, 4)), /^2026-01-02T03:04$/);

  const match = Match.create({
    config: new MatchConfig(),
    home: Team.withDefaultRoster('A'),
    away: Team.withDefaultRoster('B'),
    details,
  });
  assert.deepEqual(match.infoJSON().details, details.toJSON(), 'details are part of the shared info');
  assert.equal('details' in match.recordJSON(), false, 'and not of any role record');
  const back = Match.fromParts(match.infoJSON(), match.recordJSON(), 'scorer');
  assert.equal(back.details.refereeLabel, 'J. Smith (North Officials)');

  const old = match.infoJSON();
  delete old.details; // saved by an earlier version
  assert.equal(Match.fromParts(old, null, 'coach').details.isEmpty, true);
});

test('tournament venue is saved', () => {
  const t = Tournament.create({ name: 'Cup', teamNames: ['A', 'B'], venue: ' Hall 2 ' });
  assert.equal(Tournament.fromJSON(JSON.parse(JSON.stringify(t))).venue, 'Hall 2');
});

// ---- phases: toss, lineup, whistle, set 1, lineup, whistle, set 2 ... (toss, lineup, whistle, deciding set) ... end ---------

const kinds = (match) => match.state.phasePlan().map((p) => (p.kind === 'set' ? `set${p.set}` : p.kind)).join(' ');
const create = (config) =>
  Match.create({ config, home: Team.withDefaultRoster('Home'), away: Team.withDefaultRoster('Away') });

test('a new match waits at the toss; the toss decides the first serve; then the lineup starts set 1', () => {
  const match = create(new MatchConfig({ bestOf: 3 }));
  assert.equal(match.events.length, 0);
  assert.equal(match.state.phase, 'toss');
  assert.throws(() => match.record('startSet'), /Do the toss first/);
  assert.throws(() => match.record('point', { side: 'home' }), /no set in progress/);
  assert.throws(() => match.record('toss', { winner: 'home', serving: 'nobody', left: 'home' }), /who serves first/);
  assert.throws(() => match.record('toss', { winner: 'both', choice: 'serve' }), /Unknown side/);

  match.record('toss', { winner: 'home', serving: 'away', left: 'away' });
  assert.equal(match.state.phase, 'lineup');
  assert.match(match.state.log.at(-1).text, /Toss: Home win\. Away serve first\. Away start on the left/);

  match.record('startSet');
  assert.equal(match.state.phase, 'set');
  assert.equal(match.state.current.serving, 'away', 'the toss winner chose to receive');
  assert.equal(match.state.current.left, 'away');
  assert.throws(() => match.record('toss', { winner: 'home', serving: 'home', left: 'home' }), /Finish the current set/);
});

test('the phase plan for best of 3: toss, lineup, set 1, lineup, set 2, toss, lineup, set 3, end', () => {
  const match = create(new MatchConfig({ bestOf: 3 }));
  assert.equal(kinds(match), 'toss lineup whistle set1 lineup whistle set2 toss lineup whistle set3 end');
  assert.equal(match.state.phasePlan()[0].status, 'current');
  begin(match);
  const plan = match.state.phasePlan();
  assert.deepEqual(plan.map((p) => p.status), ['done', 'done', 'done', 'current', 'upcoming', 'upcoming', 'upcoming', 'upcoming', 'upcoming', 'upcoming', 'upcoming', 'upcoming']);
  assert.equal(new MatchConfig({ bestOf: 5 }) && kinds(create(new MatchConfig({ bestOf: 5 }))), 'toss lineup whistle set1 lineup whistle set2 lineup whistle set3 lineup whistle set4 toss lineup whistle set5 end');
  assert.equal(kinds(create(new MatchConfig({ bestOf: 1 }))), 'toss lineup whistle set1 end');
});

test('between sets: a lineup, except before the deciding set where there is a new toss first', () => {
  const match = newMatch(new MatchConfig({ bestOf: 3 }));
  points(match, 'home', 25);
  assert.equal(match.state.phase, 'lineup', 'set 2 needs only a lineup');
  match.record('startSet');
  assert.equal(match.state.current.firstServer, 'away', 'alternates without a toss');
  points(match, 'away', 25);
  assert.equal(match.state.phase, 'toss', 'sets level: toss again for the deciding set');
  assert.throws(() => match.record('startSet'), /Do the toss first/);
  match.record('toss', { winner: 'away', serving: 'away', left: 'away' });
  assert.equal(match.state.phase, 'lineup');
  match.record('startSet');
  assert.equal(match.state.current.number, 3);
  assert.equal(match.state.current.firstServer, 'away', 'the new toss decides, not the alternation');
  assert.equal(match.state.tosses.length, 2);
  points(match, 'home', 15);
  assert.equal(match.state.phase, 'finished');
  const plan = match.state.phasePlan();
  assert.equal(plan.every((p) => p.status === 'done'), true);
});

test('a match won 2-0 marks the unplayed phases as skipped', () => {
  const match = newMatch(new MatchConfig({ bestOf: 3 }));
  points(match, 'home', 25);
  advance(match);
  points(match, 'home', 25);
  const plan = match.state.phasePlan();
  assert.equal(match.state.phase, 'finished');
  assert.deepEqual(plan.filter((p) => p.status === 'skipped').map((p) => p.id), ['toss-3', 'lineup-3', 'whistle-3', 'set-3']);
  assert.equal(plan.at(-1).status, 'done');
});

test('open rules: one toss at the start, lineups after, the plan grows with the sets played', () => {
  const match = newMatch(OPEN_MATCH.config);
  assert.equal(kinds(match), 'toss lineup whistle set1 end', 'only the live set so far');
  match.record('point', { side: 'home' });
  match.record('endSet');
  assert.equal(match.state.phase, 'lineup', 'no toss: open rules have no deciding set');
  assert.equal(kinds(match), 'toss lineup whistle set1 lineup whistle set2 end');
});

test('older records that started a set with an explicit server still replay', () => {
  const match = create(new MatchConfig());
  match.events.push({ id: 'a', t: 1, type: 'startSet', serving: 'away' });
  assert.equal(match.state.current.serving, 'away');
  assert.equal(match.state.phase, 'set');
});

test('a set starts at the referee\'s first whistle: the lineup alone does not start it', () => {
  const match = create(new MatchConfig({ bestOf: 3 }));
  match.record('toss', { winner: 'home', serving: 'home', left: 'home' });
  assert.equal(match.state.phase, 'lineup');
  assert.throws(() => match.record('lineup', {}), /lineup is needed/);
  const lineups = { home: match.home.defaultLineup(), away: match.away.defaultLineup() };
  match.record('lineup', { lineups });
  assert.equal(match.state.phase, 'whistle');
  assert.equal(match.state.isLive, false);
  assert.equal(match.state.clock.startedAt, null, 'the match clock has not started');
  assert.throws(() => match.record('point', { side: 'home' }), /no set in progress/);
  const whistle = match.record('startSet');
  assert.equal(match.state.phase, 'set');
  assert.equal(match.state.current.startedAt, whistle.t, 'the set records its first whistle');
  assert.equal(match.state.clock.startedAt, whistle.t, 'the match starts at the first whistle');
  assert.match(match.state.log.at(-1).text, /Whistle: set 1 starts/);
  points(match, 'home', 25);
  assert.equal(match.state.phase, 'lineup', 'the next set needs a lineup and a whistle again');
  match.record('lineup', { lineups });
  assert.equal(match.state.phase, 'whistle');
  match.undo();
  assert.equal(match.state.phase, 'lineup', 'undo walks back from the whistle to the lineup');
});

test('the breadcrumb trail fills in as the match advances', () => {
  const trail = (m) => m.state.breadcrumbs().map((c) => `${c.label}${c.status === 'current' ? '*' : ''}`).join(' > ');
  const match = create(new MatchConfig({ bestOf: 3 }));
  assert.equal(trail(match), 'Toss*');
  match.record('toss', { winner: 'home', serving: 'home', left: 'home' });
  assert.equal(trail(match), 'Toss > Lineup*');
  const lineups = { home: match.home.defaultLineup(), away: match.away.defaultLineup() };
  match.record('lineup', { lineups });
  assert.equal(trail(match), 'Toss > Lineup > Whistle*');
  match.record('startSet');
  assert.equal(trail(match), 'Toss > Lineup > Whistle > Set 1*');
  points(match, 'home', 25);
  assert.equal(trail(match), 'Toss > Lineup > Whistle > Set 1 > Lineup*');
  match.record('lineup', { lineups });
  match.record('startSet');
  points(match, 'away', 25);
  assert.equal(trail(match), 'Toss > Lineup > Whistle > Set 1 > Lineup > Whistle > Set 2 > Toss*', 'a new toss before the deciding set');
  match.record('toss', { winner: 'away', serving: 'away', left: 'away' });
  match.record('lineup', { lineups });
  match.record('startSet');
  points(match, 'home', 15);
  assert.equal(
    trail(match),
    'Toss > Lineup > Whistle > Set 1 > Lineup > Whistle > Set 2 > Toss > Lineup > Whistle > Set 3 > End*',
  );
});

test('a 2-0 win leaves the unplayed deciding set out of the trail', () => {
  const match = newMatch(new MatchConfig({ bestOf: 3 }));
  points(match, 'home', 25);
  advance(match);
  points(match, 'home', 25);
  assert.deepEqual(match.state.breadcrumbs().map((c) => c.label), ['Toss', 'Lineup', 'Whistle', 'Set 1', 'Lineup', 'Whistle', 'Set 2', 'End']);
});

// ---- court sides: set by the toss, swapped every set, and at 8 points in the deciding set -------

test('the toss sets the left side; each set starts on the opposite side', () => {
  const match = create(new MatchConfig({ bestOf: 3 }));
  assert.equal(match.state.leftSide, 'home', 'default before the toss');
  match.record('toss', { winner: 'away', serving: 'home', left: 'away' });
  assert.equal(match.state.leftSide, 'away');
  match.record('startSet');
  assert.equal(match.state.current.left, 'away');
  assert.equal(match.state.leftSide, 'away');
  points(match, 'home', 25);
  assert.equal(match.state.phase, 'lineup');
  assert.equal(match.state.leftSide, 'home', 'between sets the screen already shows the swapped sides');
  match.record('startSet');
  assert.equal(match.state.current.left, 'home', 'set 2 starts on the other sides');
  assert.equal(match.state.leftSide, 'home');
  assert.equal(match.state.rightSide, 'away');
});

test('deciding set: a new toss picks the sides, and they change at 8 points', () => {
  const match = newMatch(new MatchConfig({ bestOf: 3 })); // home on the left
  points(match, 'home', 25);
  advance(match);
  points(match, 'away', 25);
  assert.equal(match.state.phase, 'toss');
  match.record('toss', { winner: 'home', serving: 'away', left: 'home' }); // not the alternation (set 2 began with away on the left)
  match.record('startSet');
  const set = match.state.current;
  assert.equal(set.number, 3);
  assert.equal(match.state.leftSide, 'home', 'the toss decides, not the alternation');
  for (let i = 0; i < 7; i += 1) match.record('point', { side: 'home' });
  assert.equal(set.swapped, false, '7 points: not yet');
  assert.equal(match.state.leftSide, 'home');
  match.record('point', { side: 'away' });
  match.record('point', { side: 'home' }); // home reaches 8
  assert.equal(set.swapped, true);
  assert.equal(match.state.leftSide, 'away', 'sides changed');
  assert.match(match.state.log.at(-1).text, /Teams change sides\. Away now on the left/);
  for (let i = 0; i < 5; i += 1) match.record('point', { side: 'away' });
  assert.equal(match.state.log.filter((l) => l.type === 'swap').length, 1, 'only once');
  match.undo(); // replay is deterministic
  assert.equal(match.state.leftSide, 'away');
});

test('no change of sides at 8 points in an ordinary set or under open rules', () => {
  const match = newMatch(new MatchConfig({ bestOf: 3 }));
  points(match, 'home', 10);
  assert.equal(match.state.current.swapped, false);
  const open = newMatch(OPEN_MATCH.config);
  for (let i = 0; i < 20; i += 1) open.record('point', { side: 'home' });
  assert.equal(open.state.current.swapped, false);
});

test('older toss and set records without sides still replay (home on the left)', () => {
  const match = create(new MatchConfig());
  match.events.push({ id: 'a', t: 1, type: 'toss', winner: 'away', choice: 'receive' });
  match.events.push({ id: 'b', t: 2, type: 'startSet' });
  assert.equal(match.state.current.serving, 'home');
  assert.equal(match.state.leftSide, 'home');
});

test('match details carry the organizer (name and a small logo), match type, number and court', () => {
  const logo = 'data:image/png;base64,iVBORw0KGgo=';
  const details = new MatchDetails({ organizer: ' County League ', organizerLogo: logo, matchType: 'Semi-final', matchNumber: 12, court: '3' });
  assert.equal(details.organizer, 'County League');
  assert.equal(details.matchNumber, '12');
  assert.equal(details.isEmpty, false);
  assert.deepEqual(MatchDetails.fromJSON(JSON.parse(JSON.stringify(details))).toJSON(), details.toJSON());
  assert.equal(new MatchDetails().organizerLogo, '');
  assert.throws(() => new MatchDetails({ organizerLogo: 'https://example.com/x.png' }), /small image/);
  assert.throws(() => new MatchDetails({ organizerLogo: `data:image/png;base64,${'A'.repeat(200_000)}` }), /small image/);
});

test('a tournament keeps its organizer and logo through save and load', () => {
  const logo = 'data:image/png;base64,iVBORw0KGgo=';
  const t = Tournament.create({ name: 'Cup', teamNames: ['A', 'B'], config: new MatchConfig({ bestOf: 3 }), organizer: 'League', organizerLogo: logo });
  const back = Tournament.fromJSON(JSON.parse(JSON.stringify(t)));
  assert.equal(back.organizer, 'League');
  assert.equal(back.organizerLogo, logo);
});

test('scorer: the match ends when the scorer confirms it, not at the last point', () => {
  const config = new MatchConfig({ bestOf: 1, setPoints: 5, winBy: 1 });
  const match = begin(Match.create({ config, home: Team.withDefaultRoster('Home'), away: Team.withDefaultRoster('Away'), role: 'scorer' }));
  points(match, 'home', 4);
  assert.equal(match.state.status, 'live');
  points(match, 'home', 1);
  const { state } = match;
  assert.equal(state.status, 'awaiting_end', 'the last point decides the match but does not end it');
  assert.equal(state.phase, 'confirm');
  assert.equal(state.winner, null);
  assert.equal(state.decided.side, 'home');
  assert.equal(state.breadcrumbs().at(-1).kind, 'end', 'the trail already points at the end');
  assert.throws(() => match.record('point', { side: 'away' }), DomainError, 'no more points');
  assert.throws(() => match.record('toss', { winner: 'home', serving: 'home', left: 'home' }), /Confirm the end/);
  const lastPointAt = match.events.at(-1).t;
  match.record('confirmEnd');
  assert.equal(match.state.status, 'finished');
  assert.equal(match.state.winner, 'home');
  assert.equal(match.state.clock.endedAt, lastPointAt, 'the end time is the last point awarded');
  assert.throws(() => match.record('confirmEnd'), /nothing to confirm/);
  match.undo(); // takes back the confirmation, not the point
  assert.equal(match.state.status, 'awaiting_end');
  match.undo(); // the last point: the set is live again
  assert.equal(match.state.status, 'live');
});

test('other roles and older records still end the match by themselves', () => {
  const config = new MatchConfig({ bestOf: 1, setPoints: 5, winBy: 1 });
  for (const role of ['coach', null]) {
    const match = begin(Match.create({ config, home: Team.withDefaultRoster('Home'), away: Team.withDefaultRoster('Away'), role }));
    points(match, 'home', 5);
    assert.equal(match.state.status, 'finished');
  }
  const old = begin(new Match({ config, home: Team.withDefaultRoster('Home'), away: Team.withDefaultRoster('Away'), role: 'scorer', meta: {} }));
  points(old, 'home', 5);
  assert.equal(old.state.status, 'finished', 'a scorer match saved before this rule keeps ending by itself');
});

test('scorer: a set is recorded only when the scorer confirms it', () => {
  const config = new MatchConfig({ bestOf: 3, setPoints: 5, winBy: 1 });
  const match = begin(Match.create({ config, home: Team.withDefaultRoster('Home'), away: Team.withDefaultRoster('Away'), role: 'scorer' }));
  points(match, 'home', 5);
  const { state } = match;
  assert.equal(state.status, 'awaiting_end');
  assert.equal(state.decided.kind, 'set');
  assert.equal(state.current.winner, null, 'the set is not recorded yet');
  assert.deepEqual(state.setsWon, { home: 0, away: 0 });
  assert.equal(state.phase, 'set', 'the trail stays on the set');
  assert.throws(() => match.record('point', { side: 'away' }), DomainError);
  assert.throws(() => match.record('startSet'), /Confirm the end of the set/);
  const pending = state.setRecap(1);
  assert.equal(pending.winner, 'home', 'the recap already shows who took it');
  assert.equal(pending.score.home, 5);
  const lastPointAt = match.events.at(-1).t;
  match.record('confirmEnd');
  assert.equal(match.state.status, 'between_sets');
  assert.equal(match.state.current.winner, 'home');
  assert.equal(match.state.current.endedAt, lastPointAt, 'the set ends at the last point awarded');
  assert.deepEqual(match.state.setsWon, { home: 1, away: 0 });
  assert.equal(match.state.log.filter((e) => e.type === 'setEnd').length, 1);
  advance(match);
  points(match, 'away', 5);
  assert.equal(match.state.decided.kind, 'set', 'set 2 also waits');
  match.undo();
  assert.equal(match.state.status, 'live');
});

test('a scorer match saved with only the match confirmation still closes its sets by itself', () => {
  const config = new MatchConfig({ bestOf: 3, setPoints: 5, winBy: 1 });
  const match = begin(new Match({ config, home: Team.withDefaultRoster('Home'), away: Team.withDefaultRoster('Away'), role: 'scorer', meta: { confirmEnd: true } }));
  points(match, 'home', 5);
  assert.equal(match.state.status, 'between_sets');
  advance(match);
  points(match, 'home', 5);
  assert.equal(match.state.status, 'awaiting_end');
  assert.equal(match.state.decided.kind, 'match');
});

test('a team must always have a captain on court: the captain in the lineup, or another player appointed', () => {
  const home = Team.withDefaultRoster('Home');
  home.captainId = home.players[0].id; // player 1 starts by default
  const away = Team.withDefaultRoster('Away');
  away.captainId = away.players[0].id;
  const make = () => {
    const match = Match.create({ config: new MatchConfig(), home, away });
    match.record('toss', { winner: 'home', serving: 'home', left: 'home' });
    return match;
  };
  const bench = (team) => team.players.filter((p) => !team.defaultLineup().includes(p.id));
  const lineup = (team, outId, inId) => team.defaultLineup().map((id) => (id === outId ? inId : id));

  // the captain is in the lineup: nobody to appoint
  let match = make();
  const defaults = { home: home.defaultLineup(), away: away.defaultLineup() };
  assert.doesNotThrow(() => match.record('lineup', { lineups: defaults, gameCaptains: { home: null, away: null } }));
  match.record('startSet');
  assert.equal(match.state.captainOnCourt('home'), home.captainId);

  // the captain sits out: a captain must be appointed, among the six on court
  match = make();
  const without = { home: lineup(home, home.captainId, bench(home)[0].id), away: defaults.away };
  assert.throws(() => match.record('lineup', { lineups: without, gameCaptains: { home: null, away: null } }), /Home must have a captain on court/);
  assert.throws(() => match.record('lineup', { lineups: without, gameCaptains: { home: bench(home)[1].id, away: null } }), /one of the six players on court/);
  const appointed = without.home[2];
  match.record('lineup', { lineups: without, gameCaptains: { home: appointed, away: null } });
  match.record('startSet');
  assert.equal(match.state.captainOnCourt('home'), appointed);
  assert.equal(match.state.captainOnCourt('away'), away.captainId);

  // the captain on court leaves: the coach says who is captain now
  const incoming = bench(home)[0].id;
  assert.throws(() => match.record('sub', { side: 'home', outId: appointed, inId: bench(home)[1].id, gameCaptain: bench(home)[2].id }), /one of the six players on court/);
  match.record('sub', { side: 'home', outId: appointed, inId: bench(home)[1].id, gameCaptain: without.home[0] });
  assert.equal(match.state.captainOnCourt('home'), without.home[0]);

  // the team captain coming back is the captain on court again
  match = make();
  match.record('lineup', { lineups: defaults });
  match.record('startSet');
  assert.equal(match.state.captainOnCourt('home'), home.captainId);
  match.record('sub', { side: 'home', outId: home.captainId, inId: incoming, gameCaptain: defaults.home[3] });
  assert.equal(match.state.captainOnCourt('home'), defaults.home[3]);
  match.record('sub', { side: 'home', outId: incoming, inId: home.captainId });
  assert.equal(match.state.captainOnCourt('home'), home.captainId);

  // the appointed captain leaves for the team captain: nobody to appoint, the captain takes the role back
  match = make();
  match.record('lineup', { lineups: defaults });
  match.record('startSet');
  match.record('sub', { side: 'home', outId: home.captainId, inId: incoming, gameCaptain: incoming });
  assert.equal(match.state.captainOnCourt('home'), incoming);
  assert.doesNotThrow(() => match.record('sub', { side: 'home', outId: incoming, inId: home.captainId }));
  assert.equal(match.state.skipped.length, 0);
  assert.equal(match.state.captainOnCourt('home'), home.captainId);

  // records saved before the rule had no appointment: they are still accepted, the incoming player takes over
  match = make();
  match.record('lineup', { lineups: without });
  match.record('startSet');
  assert.equal(match.state.skipped.length, 0);
  match = make();
  match.record('lineup', { lineups: defaults });
  match.record('startSet');
  match.record('sub', { side: 'home', outId: home.captainId, inId: incoming });
  assert.equal(match.state.captainOnCourt('home'), incoming);
});

test('a set can be ended early: forfeit, safety or another reason, with the match ended too if wanted', () => {
  const rules = new MatchConfig({ bestOf: 3 });
  const live = () => newMatch(rules);

  // a forfeit: the set goes to the other team, the score stays as played, the match goes on
  let match = live();
  points(match, 'home', 5);
  points(match, 'away', 3);
  match.record('endSetEarly', { reason: 'forfeit', awardedTo: 'away', note: 'Home left the court' });
  assert.equal(match.state.status, 'between_sets');
  assert.deepEqual(match.state.setsWon, { home: 0, away: 1 });
  const set = match.state.sets[0];
  assert.equal(set.winner, 'away');
  assert.deepEqual(set.score, { home: 5, away: 3 });
  assert.deepEqual(set.early, { reason: 'forfeit', note: 'Home left the court' });
  assert.ok(match.state.log.some((e) => e.type === 'setEndedEarly' && /Forfeit: Home left the court/.test(e.text)));
  // an early end is also a remark, with its time, the score and the reason
  const [remark] = match.state.remarks(1);
  assert.match(remark.text, /^Ended early at \d\d:\d\d, score Home 5–3 Away \(Forfeit: Home left the court\)\. Set awarded to Away\.$/);
  assert.equal(remark.set, 1);
  assert.equal(match.state.winner, null);

  // reasons: one of the three, and "other" needs words; a set that is not live cannot be ended
  match = live();
  assert.throws(() => match.record('endSetEarly', { reason: 'rain', awardedTo: 'home' }), /why the set ends early/);
  assert.throws(() => match.record('endSetEarly', { reason: 'other', awardedTo: 'home' }), /Say why/);
  assert.throws(() => match.record('endSetEarly', { reason: 'safety', awardedTo: 'north' }), /Unknown side/);
  match.record('endSetEarly', { reason: 'safety', awardedTo: 'home' });
  assert.throws(() => match.record('endSetEarly', { reason: 'safety', awardedTo: 'home' }), /no set in progress/);

  // ending the match with it: the team ahead in sets wins; level sets need a choice
  match = live();
  match.record('endSetEarly', { reason: 'safety', awardedTo: 'home', endMatch: true });
  assert.equal(match.state.status, 'finished');
  assert.equal(match.state.winner, 'home');
  assert.ok(match.state.log.some((e) => e.type === 'matchEnd' && /ended early/.test(e.text)));
  match = live();
  match.record('endSetEarly', { reason: 'safety', awardedTo: 'home' });
  advance(match);
  match.record('endSetEarly', { reason: 'forfeit', awardedTo: 'away', endMatch: true, matchWinner: 'away' });
  assert.equal(match.state.winner, 'away');
  match = live();
  match.record('endSetEarly', { reason: 'safety', awardedTo: 'home' });
  advance(match);
  assert.throws(() => match.record('endSetEarly', { reason: 'forfeit', awardedTo: 'away', endMatch: true }), /choose who wins the match/);
  assert.equal(match.state.status, 'live', 'a rejected event changes nothing');

  // a set that gives a team the sets it needs ends the match by itself
  match = live();
  match.record('endSetEarly', { reason: 'forfeit', awardedTo: 'home' });
  advance(match);
  match.record('endSetEarly', { reason: 'forfeit', awardedTo: 'home' });
  assert.equal(match.state.winner, 'home');
  match.undo();
  assert.equal(match.state.winner, null);
  assert.equal(match.state.status, 'live');
});

test('points can be removed from one team only, without undoing the rest', () => {
  const match = newMatch(new MatchConfig({ bestOf: 3 }));
  points(match, 'home', 4);
  points(match, 'away', 3);
  const { serving, rotations } = match.state.current;
  match.record('removePoints', { side: 'home', count: 2, reason: 'rotation' });
  const set = match.state.current;
  assert.deepEqual(set.score, { home: 2, away: 3 });
  assert.equal(set.serving, serving);
  assert.deepEqual(set.rotations, rotations);
  assert.ok(match.state.log.some((e) => e.type === 'pointsRemoved' && /2 points removed \(rotation fault\)/.test(e.text)));
  assert.throws(() => match.record('removePoints', { side: 'home', count: 3 }), /only 2 points/);
  assert.throws(() => match.record('removePoints', { side: 'home', count: 0 }), /how many/);
  assert.throws(() => match.record('removePoints', { side: 'home', count: 1, reason: 'other' }), /Say why/);
  match.undo();
  assert.deepEqual(match.state.current.score, { home: 4, away: 3 });
});

test('needsOnePoint tells when a team is one point from the set', () => {
  const match = newMatch(new MatchConfig({ bestOf: 3 }));
  points(match, 'home', 23);
  assert.equal(match.state.needsOnePoint('home'), false); // 24 would not be enough? 23+1=24 < 25
  points(match, 'home', 1);
  assert.equal(match.state.needsOnePoint('home'), true);
  assert.equal(match.state.needsOnePoint('away'), false);
});

test('a roster signature is kept per team, the latest one wins, and it must be a small PNG', () => {
  const match = newMatch(new MatchConfig({ bestOf: 3 }));
  const png = 'data:image/png;base64,AAAA';
  assert.equal(match.state.rosterSignatures.home, null);
  match.record('signRoster', { side: 'home', signature: png });
  match.record('signRoster', { side: 'home', signature: png + 'B' });
  assert.equal(match.state.rosterSignatures.home, png + 'B');
  assert.equal(match.state.rosterSignatures.away, null);
  assert.throws(() => match.record('signRoster', { side: 'home', signature: 'http://x' }), /small drawing/);
  assert.throws(() => match.record('signRoster', { side: 'north', signature: png }), /Unknown side/);
  match.undo();
  assert.equal(match.state.rosterSignatures.home, png);
});

test('the scoresheet is signed after the match by the captains, the referees and the scorer', () => {
  const match = newMatch(new MatchConfig({ bestOf: 1 }));
  const png = 'data:image/png;base64,AAAA';
  assert.throws(() => match.record('signMatch', { signer: 'scorer', signature: png }), /once the match is over/);
  points(match, 'home', 25);
  if (match.state.decided) match.record('confirmEnd');
  assert.ok(match.state.winner, 'the match is over');
  for (const signer of ['captainHome', 'captainAway', 'referee1', 'referee2', 'scorer']) match.record('signMatch', { signer, signature: png });
  assert.equal(match.state.matchSignatures.referee2, png);
  assert.throws(() => match.record('signMatch', { signer: 'coach', signature: png }), /Unknown signer/);
  assert.throws(() => match.record('signMatch', { signer: 'scorer', signature: 'x' }), /small drawing/);
});

test('remarks are kept with the set they were made in', () => {
  const match = newMatch(new MatchConfig({ bestOf: 3 }));
  match.record('remark', { text: '  Ball changed  ' });
  points(match, 'home', 3);
  match.record('remark', { text: 'Protest lodged' });
  assert.deepEqual(match.state.remarks().map((e) => [e.set, e.text]), [[1, 'Ball changed'], [1, 'Protest lodged']]);
  assert.equal(match.state.remarks(2).length, 0);
  assert.throws(() => match.record('remark', { text: '   ' }), /Write the remark/);
  assert.throws(() => match.record('remark', { text: 'x'.repeat(501) }), /500/);
});

test('a roster can be changed until the match starts, then never; a changed roster loses its signature', () => {
  const match = Match.create({ config: new MatchConfig(), home: Team.withDefaultRoster('Home'), away: Team.withDefaultRoster('Away'), role: 'scorer' });
  const repo = new Repository(new JsonStore(new MemoryStorage()), 'vk.test', Match);
  const entries = (team, edit = (e) => e) => team.players.map((p) => edit({ id: p.id, number: p.number, name: p.name, position: p.position, captain: team.captainId === p.id }));
  const ctrl = new MatchController(match, { save() {}, saveInfo() {} });
  const png = 'data:image/png;base64,AAAA';
  assert.ok(ctrl.signRoster('home', png));
  // rename a player: the roster changed, so the signature goes
  assert.ok(ctrl.updateRoster('home', entries(match.home, (e) => (e.number === 2 ? { ...e, name: 'Zed' } : e))));
  assert.equal(match.home.players[1].name, 'Zed');
  assert.equal(match.state.rosterSignatures.home, null);
  // saved again with no change: nothing to sign again
  ctrl.signRoster('home', png);
  assert.ok(ctrl.updateRoster('home', entries(match.home)));
  assert.equal(match.state.rosterSignatures.home, png);
  // checks still apply
  assert.equal(ctrl.updateRoster('home', entries(match.home).slice(0, 3)), false);
  // the first whistle: no more changes
  match.record('toss', { winner: 'home', choice: 'serve', other: 'left', serving: 'home', left: 'home' });
  match.record('lineup', { lineups: { home: match.home.defaultLineup(), away: match.away.defaultLineup() }, gameCaptains: {} });
  match.record('startSet');
  assert.equal(ctrl.updateRoster('home', entries(match.home)), false);
  assert.throws(() => match.replaceRoster('home', match.home.players, match.home.captainId), /rosters can no longer be changed/);
});

test('cards are kept as remarks with the time, set, score, who and why', () => {
  const match = newMatch(new MatchConfig({ bestOf: 3 }));
  points(match, 'home', 4);
  points(match, 'away', 2);
  const player = match.home.players[3];
  match.record('sanction', { kind: 'yellow', side: 'home', playerId: player.id, reason: 'Delaying the game' });
  match.record('sanction', { kind: 'yellowRed', side: 'away', reason: 'Protesting' });
  const [first, second] = match.state.remarks(1);
  assert.deepEqual([first.card, second.card], ['yellow', 'yellowRed'], 'the log entry says which card, so it can be drawn');
  assert.match(first.text, /^Yellow card \(Warning, no sanction\): Home #4 \(player\)\. Delaying the game\. Effect: formal notice, no point lost\. At \d\d:\d\d, set 1, score Home 4–2 Away\.$/);
  assert.match(second.text, /^Red and yellow cards together \(Expulsion, sanction\): Away coach\. Protesting\. Effect: out for the rest of the set \(noted only: nothing is changed in the score, serve or lineup\)\. At \d\d:\d\d, set 1, score Home 4–2 Away\.$/);
  // the cards change nothing in the match
  assert.deepEqual({ ...match.state.current.score }, { home: 4, away: 2 });
  match.record('sanction', { kind: 'red', side: 'home', reason: 'Insult' });
  match.record('sanction', { kind: 'disqualification', side: 'away', playerId: match.away.players[1].id, reason: 'Aggression' });
  const [, , penalty, dq] = match.state.remarks(1);
  assert.match(penalty.text, /^Red card \(Penalty, sanction\): Home coach\. Insult\. Effect: point and serve to the opponent \(noted only/);
  assert.match(dq.text, /^Red and yellow cards apart \(Disqualification, sanction\): Away #2 \(player\)\. Aggression\. Effect: out for the rest of the match \(noted only/);
  assert.deepEqual({ ...match.state.current.score }, { home: 4, away: 2 });
  assert.equal(match.state.current.serving, 'away');
  assert.throws(() => match.record('sanction', { kind: 'yellow', side: 'home', reason: '  ' }), /Say why/);
  assert.throws(() => match.record('sanction', { kind: 'blue', side: 'home', reason: 'x' }), /Choose the card/);
  assert.throws(() => match.record('sanction', { kind: 'red', side: 'home', playerId: match.away.players[0].id, reason: 'x' }), /not on that team/);
});

test('incidents list timeouts, substitutions and cards with set and score, for spectators', () => {
  const match = newMatch(new MatchConfig({ bestOf: 3 }));
  points(match, 'home', 15);
  points(match, 'away', 15);
  match.record('timeout', { side: 'away' });
  const player = match.home.players[3];
  match.record('sanction', { kind: 'yellow', side: 'home', playerId: player.id, reason: 'Delaying' });
  match.record('sanction', { kind: 'red', side: 'away', reason: 'Rude' });
  match.record('remark', { text: 'Ball changed' });
  match.record('note', { text: 'private coach note' });
  const list = match.state.incidents();
  assert.deepEqual(list.map((i) => i.type), ['timeout', 'remark', 'remark', 'remark']);
  assert.equal(list[0].score, '15–15');
  assert.equal(list[0].set, 1);
  assert.equal(list[1].text, `Yellow card for Home player ${player.label}`);
  assert.equal(list[2].text, 'Red card for Away coach');
  assert.equal(list[3].text, 'Remark: Ball changed');
  assert.equal(match.state.incidents(2).length, 0);
});

test('rosters start empty everywhere, and a match cannot start with a short roster', () => {
  const t = Tournament.create({ name: 'Cup', teamNames: ['A', 'B'], config: new MatchConfig() });
  assert.deepEqual(t.teams.map((x) => x.players.length), [0, 0]);
  const match = Match.create({ config: new MatchConfig(), home: t.teams[0], away: t.teams[1], role: 'scorer' });
  const controller = new MatchController(match, { save() {}, saveInfo() {}, get: () => match });
  const errors = [];
  controller.on('error', (message) => errors.push(message));
  assert.equal(controller.toss('home', 'home', 'home'), false);
  assert.match(errors.at(-1), /A needs at least 6 players/);
  assert.equal(match.events.length, 0, 'nothing was recorded');
  match.replaceRoster('home', Team.fromRoster('A', '1 a\n2 b\n3 c\n4 d\n5 e\n6 f').players, null);
  assert.equal(controller.toss('home', 'home', 'home'), false);
  assert.match(errors.at(-1), /B needs at least 6 players/, 'both teams need a roster');
});

test('the tie-break remembers each team\'s score at the change of sides', () => {
  const match = begin(
    Match.create({
      config: new MatchConfig({ name: 'Decider', bestOf: 3, setPoints: 15, tieBreakPoints: 15 }),
      home: Team.fromRoster('Falcons', '1 a\n2 b\n3 c\n4 d\n5 e\n6 f\n7 g'),
      away: Team.fromRoster('Wolves', '11 k\n12 l\n13 m\n14 n\n15 o\n16 p\n17 q'),
    }),
  );
  const score = (side, n) => Array.from({ length: n }, () => match.record('point', { side }));
  const finishSet = (winner) => {
    score(winner, 15);
    if (match.state.status === 'between_sets') advance(match);
  };
  finishSet('home');
  finishSet('away'); // one set each: set 3 decides
  assert.equal(match.state.current.number, 3);
  score('home', 3);
  score('away', 3);
  assert.equal(match.state.current.swapped, false);
  assert.equal(match.state.current.swapScore, null, 'nothing before the change of sides');
  score('away', 5); // 3-8: the away team reaches 8
  const set = match.state.current;
  assert.equal(set.swapped, true);
  assert.deepEqual(set.swapScore, { home: 3, away: 8 });
  score('home', 4);
  assert.deepEqual(match.state.current.swapScore, { home: 3, away: 8 }, 'fixed at the moment of the change');
});

test('everything before the first whistle can be changed: the toss and the lineup, in any order', () => {
  const match = Match.create({
    config: new MatchConfig({ name: 'Cup', bestOf: 3, setPoints: 25 }),
    home: Team.fromRoster('Home', '1 a\n2 b\n3 c\n4 d\n5 e\n6 f\n7 g'),
    away: Team.fromRoster('Away', '11 k\n12 l\n13 m\n14 n\n15 o\n16 p\n17 q'),
  });
  match.record('toss', { winner: 'home', serving: 'home', left: 'home' });
  match.record('toss', { winner: 'away', serving: 'away', left: 'home' }); // the first toss was entered wrongly
  assert.equal(match.state.phase, 'lineup');
  assert.deepEqual(match.state.tosses.map((t) => [t.winner, t.serving]), [['away', 'away']], 'one toss for the set, the corrected one');
  assert.match(match.state.log.at(-1).text, /Toss changed: Away win/);

  const lineups = { home: match.home.defaultLineup(), away: match.away.defaultLineup() };
  match.record('lineup', { set: 1, lineups });
  assert.equal(match.state.phase, 'whistle');
  const other = { home: [...lineups.home].reverse(), away: lineups.away };
  match.record('lineup', { set: 1, lineups: other }); // and the lineup again
  match.record('toss', { winner: 'home', serving: 'away', left: 'away' }); // and the toss again, after the lineup
  assert.equal(match.state.phase, 'whistle', 'the lineup stays confirmed');
  assert.deepEqual(match.state.pendingLineups.home, other.home);

  match.record('startSet');
  assert.equal(match.state.current.serving, 'away');
  assert.equal(match.state.current.left, 'away');
  assert.deepEqual(match.state.current.startLineups.home, other.home, 'the set starts with the last version of each step');
  assert.throws(() => match.record('toss', { winner: 'home', serving: 'home', left: 'home' }), /Finish the current set/, 'after the whistle it is final');
  assert.deepEqual(match.state.skipped, [], 'nothing was skipped on replay');
});
