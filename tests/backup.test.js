import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JsonStore, MemoryStorage } from '../js/core/Storage.js';
import { Backup } from '../js/models/Backup.js';
import { Match } from '../js/models/Match.js';
import { MatchConfig } from '../js/models/MatchConfig.js';
import { MatchLibrary } from '../js/models/MatchLibrary.js';
import { Team } from '../js/models/Team.js';
import { begin } from './helpers.js';

const score = (match, side, n) => {
  for (let i = 0; i < n; i += 1) match.record('point', { side });
};

const device = () => new JsonStore(new MemoryStorage());

/** A device with one scorer match with a few points, and a coach record of the same match. */
const seeded = () => {
  const store = device();
  const library = new MatchLibrary({ store, roles: ['scorer', 'coach'] });
  const match = begin(Match.create({ config: new MatchConfig(), home: Team.withDefaultRoster('Home'), away: Team.withDefaultRoster('Away'), role: 'scorer' }), 'home');
  score(match, 'home', 5);
  score(match, 'away', 3);
  library.forRole('scorer').create(match);
  store.write('vk.players', [{ id: 'p1', name: 'Ann' }]);
  store.write('vk.teams', [{ id: 't1', name: 'Us', roster: [], captainId: null }]);
  store.write('vk.tournaments', [{ id: 'tour1', name: 'Cup' }]);
  return { store, library, match };
};

test('scorer and coach back up different data', () => {
  const { store } = seeded();
  const scorer = Backup.create(store, 'scorer').data;
  const coach = Backup.create(store, 'coach').data;
  assert.equal(scorer.matches.length, 1);
  assert.equal(Object.keys(scorer.records).length, 1);
  assert.equal(scorer.players, undefined);
  assert.equal(scorer.teams, undefined);
  assert.deepEqual(coach.players.map((p) => p.name), ['Ann']);
  assert.equal(coach.teams.length, 1);
  assert.deepEqual(coach.records, {}); // the coach scouted nothing: the scorer's record is not in the coach's file
  assert.equal(scorer.tournaments.length, 1);
});

test('export, wipe, import: the match comes back and replays to the same score', () => {
  const { store, match } = seeded();
  const file = JSON.parse(JSON.stringify(Backup.create(store, 'scorer'))); // as written to disk and read back
  const fresh = device();
  const report = Backup.restore(fresh, file, 'scorer');
  assert.equal(report.counts.matches, 1);
  const library = new MatchLibrary({ store: fresh, roles: ['scorer', 'coach'] });
  const back = library.forRole('scorer').get(match.id);
  assert.deepEqual(back.state.points, match.state.points);
  assert.equal(back.events.length, match.events.length);
  assert.equal(fresh.read('vk.tournaments').length, 1);
});

test('a single-match export holds just that match', () => {
  const { store, match } = seeded();
  const library = new MatchLibrary({ store, roles: ['scorer', 'coach'] });
  const other = begin(Match.create({ config: new MatchConfig(), home: Team.withDefaultRoster('X'), away: Team.withDefaultRoster('Y'), role: 'scorer' }), 'home');
  library.forRole('scorer').create(other);
  const file = Backup.create(store, 'scorer', { matchId: match.id });
  assert.equal(file.scope, 'match');
  assert.deepEqual(file.data.matches.map((m) => m.id), [match.id]);
  assert.deepEqual(Object.keys(file.data.records), [match.id]);
  assert.match(Backup.fileName(file), /^volley-keeper-scorer-match-\d{4}-\d\d-\d\d\.json$/);
});

test('importing merges: same ids are replaced, other matches are kept', () => {
  const { store, match } = seeded();
  const file = JSON.parse(JSON.stringify(Backup.create(store, 'scorer')));
  const library = new MatchLibrary({ store, roles: ['scorer', 'coach'] });
  const other = begin(Match.create({ config: new MatchConfig(), home: Team.withDefaultRoster('X'), away: Team.withDefaultRoster('Y'), role: 'scorer' }), 'home');
  library.forRole('scorer').create(other);
  assert.equal(Backup.inspect(store, file, 'scorer').replaces, 1);
  Backup.restore(store, file, 'scorer');
  assert.equal(store.read('vk.matches').length, 2);
  assert.ok(store.read('vk.matches').some((i) => i.id === match.id));
});

test('bad files are refused without touching the device', () => {
  const { store } = seeded();
  const good = JSON.parse(JSON.stringify(Backup.create(store, 'scorer')));
  const target = device();
  const refuse = (json, role = 'scorer') => {
    const r = Backup.inspect(target, json, role);
    assert.equal(r.ok, false);
    assert.throws(() => Backup.restore(target, json, role));
    return r.error;
  };
  refuse({ hello: 1 });
  refuse(null);
  assert.match(refuse(good, 'coach'), /scorer backup/);
  assert.match(refuse({ ...good, schema: 99 }), /newer version/);
  assert.match(refuse({ ...good, data: { ...good.data, matches: [{ id: 'x' }] } }), /incomplete/);
  assert.match(refuse({ ...good, data: { ...good.data, records: { [good.data.matches[0].id]: { events: 'no' } } } }), /event list/);
  assert.equal(target.read('vk.matches', null), null);
});

test('spectators have no backup', () => {
  assert.equal(Backup.supports('spectator'), false);
});

test('a scorer\'s backup leaves out what belongs to an organizer', async () => {
  const { Backup } = await import('../js/models/Backup.js');
  const { JsonStore, MemoryStorage } = await import('../js/core/Storage.js');
  const store = new JsonStore(new MemoryStorage());
  store.write('vk.matches', [{ id: 'mine', home: {}, away: {} }, { id: 'organizers', home: {}, away: {}, tournamentId: null }, { id: 'in-tournament', home: {}, away: {}, tournamentId: 't1' }]);
  store.write('vk.records.scorer', { mine: { events: [{ id: 'a' }], meta: {} }, organizers: { events: [{ id: 'b' }], meta: {} }, 'in-tournament': { events: [], meta: {} } });
  store.write('vk.tournaments', [{ id: 't1', name: 'Theirs' }]);
  const file = Backup.create(store, 'scorer', { exclude: { matches: ['organizers'], tournaments: ['t1'] } });
  assert.deepEqual(file.data.matches.map((m) => m.id), ['mine']);
  assert.deepEqual(Object.keys(file.data.records), ['mine']);
  assert.deepEqual(file.data.tournaments, []);
  assert.throws(() => Backup.create(store, 'scorer', { matchId: 'organizers', exclude: { matches: ['organizers'] } }), /belongs to its organizer/);
  assert.equal(Backup.create(store, 'scorer').data.matches.length, 3, 'nothing is withheld by default');
});
