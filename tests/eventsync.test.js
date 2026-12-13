import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BackendError } from '../js/core/Backend.js';
import { JsonStore, MemoryStorage } from '../js/core/Storage.js';
import { Match } from '../js/models/Match.js';
import { MatchConfig } from '../js/models/MatchConfig.js';
import { MatchLibrary } from '../js/models/MatchLibrary.js';
import { EventSync } from '../js/models/EventSync.js';
import { Team } from '../js/models/Team.js';
import { begin } from './helpers.js';

// ---- a fake server that follows the rules of migrations/0001_init.sql ------------------

const TYPES = {
  official: ['toss', 'lineup', 'startSet', 'point', 'removePoints', 'signRoster', 'signMatch', 'timeout', 'sub', 'fivePlayers', 'remark', 'sanction', 'endSet', 'endSetEarly', 'confirmEnd', 'endMatch'],
  coach: ['toss', 'lineup', 'startSet', 'point', 'removePoints', 'signRoster', 'signMatch', 'timeout', 'sub', 'fivePlayers', 'formation', 'note', 'remark', 'sanction', 'scout', 'planSub', 'dropPlan', 'endSet', 'endSetEarly', 'confirmEnd', 'endMatch'],
  public: ['toss', 'lineup', 'startSet', 'point', 'removePoints', 'timeout', 'sub', 'fivePlayers', 'remark', 'sanction', 'endSet', 'endSetEarly', 'confirmEnd', 'endMatch'],
};
const denied = (message) => Object.assign(new BackendError(message, { kind: 'denied', code: '42501' }));

class FakeServer {
  matches = new Map(); // id -> { scorerId, home, away, publicInfo }
  official = new Map(); // matchId -> rows
  coach = new Map(); // `${team}:${match}` -> rows
  shares = new Map(); // token -> matchId
  listeners = new Set();
  nudges = new Set();
  pushes = 0;

  #row(rows, event, who, device) {
    const { id, type, t, ...payload } = event;
    const row = { seq: rows.length + 1, event_id: id, type, t, payload, author: who, device };
    rows.push(row);
    return row;
  }

  push(kind, user, device, matchId, teamId, events) {
    this.pushes += 1;
    const match = this.matches.get(matchId);
    if (kind === 'official' && (!match || match.scorerId !== user.id || user.role !== 'scorer')) throw denied('you are not the scorer of this match');
    if (kind === 'coach' && !(user.role === 'coach' && user.teams.includes(teamId) && [match?.home, match?.away].includes(teamId))) throw denied('you are not a coach of this team');
    if (events.length > 500) throw new BackendError('batch too large', { kind: 'invalid', code: '54000' });
    const rows = kind === 'official' ? this.official.get(matchId) ?? this.official.set(matchId, []).get(matchId) : this.coach.get(`${teamId}:${matchId}`) ?? this.coach.set(`${teamId}:${matchId}`, []).get(`${teamId}:${matchId}`);
    return events.map((e) => {
      if (!e.id) return { id: null, outcome: 'rejected', seq: null, reason: 'bad_event_id' };
      if (!TYPES[kind].includes(e.type)) return { id: e.id, outcome: 'rejected', seq: null, reason: 'type_not_allowed' };
      const known = rows.find((r) => r.event_id === e.id);
      if (known) return { id: e.id, outcome: 'duplicate', seq: known.seq, reason: null };
      const row = this.#row(rows, e, user.id, device);
      if (kind === 'official') this.#publish(matchId, row);
      return { id: e.id, outcome: 'accepted', seq: row.seq, reason: null };
    });
  }

  #publish(matchId, row) {
    for (const l of this.listeners) if (l.matchId === matchId) l.onRow({ seq: row.seq, event: { ...row.payload, id: row.event_id, type: row.type, t: row.t } });
    if (TYPES.public.includes(row.type)) for (const n of this.nudges) if (this.shares.get(n.token) === matchId) n.onNudge();
  }

  fetch(kind, user, { matchId, teamId, after, limit }) {
    if (kind === 'coach' && !user.teams.includes(teamId)) return [];
    const rows = (kind === 'official' ? this.official.get(matchId) : this.coach.get(`${teamId}:${matchId}`)) ?? [];
    return rows.filter((r) => r.seq > after).slice(0, limit).map((r) => ({ seq: r.seq, event: { ...r.payload, id: r.event_id, type: r.type, t: r.t } }));
  }
}

/** A Backend-shaped object bound to one user and one "network". */
class FakeBackend {
  online = true;
  constructor(server, user, deviceId = 'dev') {
    this.server = server;
    this.user = user;
    this.deviceId = deviceId;
    this.profile = user ? { userId: user.id, role: user.role, teams: user.teams ?? [] } : null;
  }
  get role() { return this.user?.role ?? null; }
  get canSync() { return Boolean(this.user); }
  #net() { if (!this.online) throw new BackendError('Failed to fetch', { kind: 'offline' }); }
  async pushEvents(kind, { matchId, teamId, events }) { this.#net(); return this.server.push(kind, this.user, this.deviceId, matchId, teamId, JSON.parse(JSON.stringify(events))); }
  async fetchEvents(kind, args) { this.#net(); return this.server.fetch(kind, this.user, { limit: 1000, ...args }); }
  async matchTeams(matchId) { this.#net(); const m = this.server.matches.get(matchId); return m ? { home: m.home, away: m.away } : null; }
  async subscribe(kind, { matchId }, handlers) {
    const l = { matchId, ...handlers };
    this.server.listeners.add(l);
    queueMicrotask(() => handlers.onStatus('SUBSCRIBED'));
    return () => this.server.listeners.delete(l);
  }
  async spectatorMatch(token) { const id = this.server.shares.get(token); const m = id && this.server.matches.get(id); return m ? { matchId: id, status: 'live', publicInfo: m.publicInfo } : null; }
  async spectatorEvents(token, { after = 0, limit = 500 }) {
    this.#net();
    const id = this.server.shares.get(token);
    return (this.server.official.get(id) ?? []).filter((r) => r.seq > after && TYPES.public.includes(r.type)).slice(0, limit).map((r) => ({ seq: r.seq, event: { ...r.payload, id: r.event_id, type: r.type, t: r.t } }));
  }
  async subscribeSpectator(token, handlers) {
    const n = { token, ...handlers };
    this.server.nudges.add(n);
    queueMicrotask(() => handlers.onStatus('SUBSCRIBED'));
    return () => this.server.nudges.delete(n);
  }
  async matchInfos(ids) { this.#net(); return ids.filter((id) => this.server.matches.has(id)).map((id) => ({ id, info: this.server.matches.get(id).info })); }
  async publishInfo(matchId, info) { this.server.matches.get(matchId).publicInfo = JSON.parse(JSON.stringify(info)); }
}

// ---- devices and matches ---------------------------------------------------------------

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const device = (server, user, deviceId, { coachSharing = true } = {}) => {
  const store = new JsonStore(new MemoryStorage());
  const library = new MatchLibrary({ store, roles: ['scorer', 'coach'] });
  const backend = new FakeBackend(server, user, deviceId);
  const sync = new EventSync({ store, backend, matches: library, batchSize: 3, coachSharing });
  return { store, library, backend, sync, scorer: library.forRole('scorer'), coach: library.forRole('coach'), spectator: library.forRole('scorer') };
};

const SCORER = { id: 'u-scorer', role: 'scorer', teams: [] };
const COACH = { id: 'u-coach', role: 'coach', teams: ['T1'] };
const OTHER_COACH = { id: 'u-coach2', role: 'coach', teams: ['T9'] };
const NEW_SCORER = { id: 'u-scorer2', role: 'scorer', teams: [] };

const newMatch = (role = 'scorer') =>
  begin(
    Match.create({
      config: new MatchConfig({ name: 'Test', bestOf: 3, setPoints: 25 }),
      home: Team.fromRoster('Falcons', '1 A\n2 B\n3 C\n4 D\n5 E\n6 F\n7 G\n8 H'),
      away: Team.fromRoster('Wolves', '11 K\n12 L\n13 M\n14 N\n15 O\n16 P\n17 Q'),
      role,
    }),
  );

const world = () => {
  const server = new FakeServer();
  const scorer = device(server, SCORER, 'phone-1');
  const match = newMatch();
  scorer.scorer.create(match);
  server.matches.set(match.id, { scorerId: SCORER.id, home: 'T1', away: 'T2', publicInfo: {}, info: JSON.parse(JSON.stringify(match.infoJSON())) });
  return { server, scorer, match };
};

const score = (device, match, n, side = 'home') => {
  for (let i = 0; i < n; i += 1) match.record('point', { side });
  device.scorer.save(match);
};

// ---- scorer: outbox ----------------------------------------------------------------------------

test('the scorer uploads its events in order, in batches, and the server numbers them', async () => {
  const { server, scorer, match } = world();
  score(scorer, match, 5);
  assert.equal(scorer.sync.status('scorer', match.id).pending, 7); // toss, startSet, 5 points
  const result = await scorer.sync.flush('scorer', match.id);
  assert.deepEqual([result.accepted, result.rejected, result.error], [7, 0, null]);
  assert.equal(server.pushes, 3, 'batches of 3');
  const rows = server.official.get(match.id);
  assert.deepEqual(rows.map((r) => r.seq), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(rows.map((r) => r.event_id), match.events.map((e) => e.id), 'same order as scored');
  assert.equal(rows[0].device, 'phone-1');
  assert.equal(scorer.sync.status('scorer', match.id).pending, 0);
});

test('offline: nothing is lost, the events wait and go up when the connection is back', async () => {
  const { server, scorer, match } = world();
  scorer.backend.online = false;
  score(scorer, match, 3);
  const failed = await scorer.sync.flush('scorer', match.id);
  assert.equal(failed.error.kind, 'offline');
  assert.equal(scorer.sync.status('scorer', match.id).pending, 5);
  assert.equal(scorer.sync.status('scorer', match.id).blocked, null, 'offline is not a refusal');
  scorer.backend.online = true;
  score(scorer, match, 2);
  await scorer.sync.flush('scorer', match.id);
  assert.equal(scorer.sync.status('scorer', match.id).pending, 0);
  assert.equal(server.official.get(match.id).length, 7);
});

test('the outbox survives a reload: it is the record minus what the server acknowledged', async () => {
  const { scorer, match } = world();
  score(scorer, match, 2);
  await scorer.sync.flush('scorer', match.id);
  score(scorer, match, 2);
  const reloaded = new EventSync({ store: scorer.store, backend: scorer.backend, matches: scorer.library });
  assert.equal(reloaded.status('scorer', match.id).pending, 2);
});

test('uploading twice is harmless: the server reports duplicates and keeps one copy', async () => {
  const { server, scorer, match } = world();
  score(scorer, match, 2);
  await scorer.sync.flush('scorer', match.id);
  // the acknowledgement was lost on the way back: forget it and send again
  scorer.store.write('vk.sync', {});
  const again = await scorer.sync.flush('scorer', match.id);
  assert.equal(again.duplicate, 4);
  assert.equal(again.accepted, 0);
  assert.equal(server.official.get(match.id).length, 4);
});

test('a rejected event stays in the record, is marked with the reason and is never retried by itself', async () => {
  const { server, scorer, match } = world();
  score(scorer, match, 1);
  match.events.push({ id: 'bad-1', t: Date.now(), type: 'note', text: 'coach-only type' }); // not an official type
  scorer.scorer.save(match);
  score(scorer, match, 1);
  const result = await scorer.sync.flush('scorer', match.id);
  assert.equal(result.rejected, 1);
  assert.deepEqual(scorer.sync.status('scorer', match.id).rejected, [{ id: 'bad-1', type: 'note', reason: 'type_not_allowed' }]);
  assert.equal(scorer.library.readRecord('scorer', match.id).events.some((e) => e.id === 'bad-1'), true, 'never dropped');
  assert.equal(server.official.get(match.id).length, 4, 'the events around it went through');
  assert.equal(scorer.sync.pending('scorer', match.id).length, 0, 'and it is not resent forever');
  const retry = await scorer.sync.retryRejected('scorer', match.id);
  assert.equal(retry.rejected, 1, 'retry asks again');
});

test('a scorer who is no longer assigned is refused as a whole; events stay, the reason is shown', async () => {
  const { server, scorer, match } = world();
  score(scorer, match, 2);
  server.matches.get(match.id).scorerId = NEW_SCORER.id; // an admin reassigned the match
  const result = await scorer.sync.flush('scorer', match.id);
  assert.equal(result.error.kind, 'denied');
  const status = scorer.sync.status('scorer', match.id);
  assert.match(status.blocked, /not the scorer/);
  assert.equal(status.pending, 4, 'kept, not dropped');
  assert.equal(server.official.get(match.id), undefined, 'nothing reached the stream');
});

test('only a scorer uploads official events', async () => {
  const { server, match } = world();
  const coach = device(server, COACH);
  coach.library.writeInfo({ ...new Match({ ...match }).infoJSON() });
  coach.library.writeRecord('scorer', match.id, { events: [{ id: 'x', t: 1, type: 'point', side: 'home' }], meta: {} });
  const result = await coach.sync.flush('scorer', match.id);
  assert.equal(result.sent, 0);
  assert.equal(server.pushes, 0);
});

// ---- coach ---------------------------------------------------------------------------------------

test('the coach writes to its own stream, never the official one, and only for its own team', async () => {
  const { server, match } = world();
  const coach = device(server, COACH);
  coach.library.writeInfo(match.infoJSON());
  const mine = newMatch('coach');
  mine.id = match.id;
  mine.record('scout', { side: 'home', playerId: mine.home.players[0].id, skill: 'serve', level: 2 });
  coach.coach.save(mine);
  const result = await coach.sync.flush('coach', match.id);
  assert.equal(result.accepted, mine.events.length);
  assert.equal(server.coach.get(`T1:${match.id}`).length, mine.events.length);
  assert.equal(server.official.get(match.id), undefined, 'the official stream is untouched');

  const outsider = device(server, OTHER_COACH);
  outsider.library.writeRecord('coach', match.id, { events: [{ id: 'z', t: 1, type: 'scout', side: 'home' }], meta: {} });
  const refused = await outsider.sync.flush('coach', match.id);
  assert.match(outsider.sync.status('coach', match.id).blocked, /not part of this match/);
  assert.equal(refused.accepted ?? 0, 0);
});

test('a coach restores its own stream on a new device', async () => {
  const { server, match } = world();
  const first = device(server, COACH);
  first.library.writeRecord('coach', match.id, { events: [{ id: 'c1', t: 1, type: 'note', text: 'serve short' }, { id: 'c2', t: 2, type: 'scout', side: 'home' }], meta: {} });
  await first.sync.flush('coach', match.id);
  const second = device(server, COACH);
  second.library.writeInfo(match.infoJSON());
  await second.sync.catchUp('coach-own', match.id);
  assert.deepEqual(second.library.readRecord('coach', match.id).events.map((e) => e.id), ['c1', 'c2']);
  assert.equal(second.sync.pending('coach', match.id).length, 0, 'restored events are not uploaded again');
});

// ---- catch-up and live ---------------------------------------------------------------------------------

test('a coach device catches up on the official stream after being offline, and the replay matches the scorer', async () => {
  const { server, scorer, match } = world();
  score(scorer, match, 6);
  await scorer.sync.flush('scorer', match.id);
  const coach = device(server, COACH);
  coach.library.writeInfo(match.infoJSON());
  const { added } = await coach.sync.catchUp('scorer', match.id);
  assert.equal(added, 8);
  const seen = coach.library.forRole('scorer').get(match.id);
  assert.equal(seen.state.current.score.home, 6);
  assert.equal(seen.state.current.score.home, scorer.scorer.get(match.id).state.current.score.home);
  assert.equal(coach.sync.status('scorer', match.id).lastSeq, 8);
  score(scorer, match, 2);
  await scorer.sync.flush('scorer', match.id);
  assert.equal((await coach.sync.catchUp('scorer', match.id)).added, 2, 'only what is new');
});

test('live: new official events reach a watching coach, and a gap triggers a catch-up', async () => {
  const { server, scorer, match } = world();
  const coach = device(server, COACH);
  coach.library.writeInfo(match.infoJSON());
  const stop = await coach.sync.watch(match.id);
  await settle();
  score(scorer, match, 3);
  await scorer.sync.flush('scorer', match.id);
  await settle();
  assert.equal(coach.library.forRole('scorer').get(match.id).state.current.score.home, 3);

  // the coach drops off, the scorer goes on, then a single live row arrives with a gap before it
  const missed = server.official.get(match.id);
  stop();
  score(scorer, match, 3);
  await scorer.sync.flush('scorer', match.id);
  const stop2 = await coach.sync.watch(match.id);
  await settle();
  assert.equal(coach.library.forRole('scorer').get(match.id).state.current.score.home, 6, 'reconnecting catches up');
  assert.equal(missed.length, 8);
  stop2();
});

test('an open screen is told when remote events arrive', async () => {
  const { server, scorer, match } = world();
  score(scorer, match, 1);
  await scorer.sync.flush('scorer', match.id);
  const coach = device(server, COACH);
  coach.library.writeInfo(match.infoJSON());
  const seen = [];
  coach.library.forRole('scorer').on('change', (e) => seen.push(e));
  await coach.sync.catchUp('scorer', match.id);
  assert.equal(seen.some((e) => e.external), true);
});

// ---- takeover ---------------------------------------------------------------------------------------------

test('scorer takeover: the new scorer replays the stream and continues; the old device is refused and says why', async () => {
  const { server, scorer, match } = world();
  score(scorer, match, 4);
  await scorer.sync.flush('scorer', match.id);
  score(scorer, match, 2); // not uploaded: the first phone died with these
  server.matches.get(match.id).scorerId = NEW_SCORER.id;

  const spare = device(server, NEW_SCORER, 'phone-2');
  spare.library.writeInfo(match.infoJSON());
  await spare.sync.catchUp('scorer', match.id);
  const resumed = spare.scorer.get(match.id);
  assert.equal(resumed.state.current.score.home, 4);
  resumed.record('point', { side: 'away' });
  spare.scorer.save(resumed);
  const result = await spare.sync.flush('scorer', match.id);
  assert.equal(result.accepted, 1, 'only the new event goes up; the pulled ones are not resent');
  assert.equal(server.official.get(match.id).at(-1).seq, 7);

  const old = await scorer.sync.flush('scorer', match.id);
  assert.equal(old.error.kind, 'denied');
  assert.equal(scorer.sync.status('scorer', match.id).pending, 2);
});

// ---- spectators ---------------------------------------------------------------------------------------------

test('a spectator joins by token, sees only public events and gets live updates', async () => {
  const { server, scorer, match } = world();
  server.shares.set('tok', match.id);
  await scorer.sync.publishInfo(match.id);
  score(scorer, match, 2);
  match.record('note', { text: 'private' }).id; // a non-public type, if the local rules allow it
  scorer.scorer.save(match);
  await scorer.sync.flush('scorer', match.id);

  const fan = device(server, null);
  const joined = await fan.sync.follow('tok');
  assert.equal(joined.matchId, match.id);
  assert.equal(fan.library.info(match.id).home.name, 'Falcons', 'the public info makes the match appear in the list');
  const types = fan.library.readRecord('scorer', match.id).events.map((e) => e.type);
  assert.equal(types.includes('note'), false, 'private coach data never reaches a spectator');
  assert.equal(fan.library.forRole('scorer').get(match.id).state.current.score.home, 2);

  score(scorer, match, 3);
  await scorer.sync.flush('scorer', match.id);
  await settle();
  assert.equal(fan.library.forRole('scorer').get(match.id).state.current.score.home, 5);
  joined.stop();
});

test('a link that is not valid says so', async () => {
  const fan = device(new FakeServer(), null);
  await assert.rejects(() => fan.sync.follow('nope'), /not valid/);
});

test('the scorer publishes only the public part of the match info', async () => {
  const { server, scorer, match } = world();
  await scorer.sync.publishInfo(match.id);
  const published = server.matches.get(match.id).publicInfo;
  assert.deepEqual(Object.keys(published).sort(), ['away', 'config', 'createdAt', 'details', 'fixtureId', 'home', 'id', 'tournamentId']);
  const players = [...published.home.players, ...published.away.players];
  assert.equal(players.length, 15, 'every player is there for the numbers');
  assert.equal(players.every((p) => p.name === '' && p.number), true, 'shirt numbers only, no player names');
  assert.equal(published.home.name, 'Falcons', 'team names stay');
  assert.equal(scorer.library.info(match.id).home.players[0].name !== '', true, 'the scorer still has the names');
});

// ---- indicator ---------------------------------------------------------------------------------------------

test('unsynced() lists the matches that still have something to send, for the indicator', async () => {
  const { scorer, match } = world();
  score(scorer, match, 1);
  scorer.store.write('vk.sync', { [`scorer:${match.id}`]: {} });
  assert.equal(scorer.sync.unsynced().length, 1);
  await scorer.sync.flush('scorer', match.id);
  assert.equal(scorer.sync.unsynced().length, 0);
});

test('flushAll sends every stream with pending events, including ones that never synced before', async () => {
  const { server, scorer, match } = world();
  score(scorer, match, 2);
  const results = await scorer.sync.flushAll();
  assert.equal(results[0].accepted, 4);
  assert.equal(server.official.get(match.id).length, 4);
});

test('undo of an event the server already has is reported as a divergence, not hidden', async () => {
  const { scorer, match } = world();
  score(scorer, match, 2);
  await scorer.sync.flush('scorer', match.id);
  match.undo();
  scorer.scorer.save(match);
  assert.equal(scorer.sync.status('scorer', match.id).diverged, 1);
});

test('open() wires each role: spectator follows again by token, coach watches, scorer catches up', async () => {
  const { server, scorer, match } = world();
  server.shares.set('tok', match.id);
  await scorer.sync.publishInfo(match.id);
  score(scorer, match, 2);
  await scorer.sync.flush('scorer', match.id);

  const fan = device(server, null);
  (await fan.sync.follow('tok')).stop();
  fan.library.writeRecord('scorer', match.id, { events: [], meta: {} });
  fan.store.write('vk.sync', {});
  const stopFan = fan.sync.open('spectator', match.id);
  await settle();
  await settle();
  assert.equal(fan.library.readRecord('scorer', match.id).events.length, 4, 'followed again from the saved token');
  stopFan();

  const coach = device(server, COACH);
  coach.library.writeInfo(match.infoJSON());
  const stopCoach = coach.sync.open('coach', match.id);
  await settle();
  await settle();
  score(scorer, match, 1);
  await scorer.sync.flush('scorer', match.id);
  await settle();
  assert.equal(coach.library.forRole('scorer').get(match.id).state.current.score.home, 3);
  stopCoach();
  assert.equal(server.listeners.size, 0, 'stopping releases the live link');
});

test('the coach learns the name of the assigned team when the match is opened', async () => {
  const { server, match } = world();
  const coach = device(server, { ...COACH, teams: ['T1'] });
  coach.backend.profile.teamNames = { T1: 'Falcons' };
  coach.library.writeInfo(match.infoJSON());
  assert.equal(coach.sync.coachTeamName(match.id), null);
  await coach.sync.catchUp('coach-own', match.id);
  assert.equal(coach.sync.coachTeamName(match.id), 'Falcons');
});

test('by default only scorer data is shared: a coach\'s scouting is never uploaded, but the official record is still read', async () => {
  const { server, scorer, match } = world();
  score(scorer, match, 2);
  await scorer.sync.flush('scorer', match.id);
  const coach = device(server, COACH, 'tablet', { coachSharing: false });
  coach.library.writeInfo(match.infoJSON());
  coach.library.writeRecord('coach', match.id, { events: [{ id: 'c1', t: 1, type: 'scout', side: 'home' }], meta: {} });
  const result = await coach.sync.flush('coach', match.id);
  assert.equal(result.sent, 0);
  assert.equal(server.coach.size, 0, 'nothing reached the coach stream');
  assert.equal(coach.sync.unsynced().length, 0, 'and the coach is not told something is unsent');
  assert.equal((await coach.sync.catchUp('coach-own', match.id)).added, 0);
  // reading the official record still works, and the assigned team name is learned
  coach.backend.profile.teamNames = { T1: 'Falcons' };
  const stop = coach.sync.open('coach', match.id);
  await settle();
  await settle();
  assert.equal(coach.library.forRole('scorer').get(match.id).state.current.score.home, 2);
  assert.equal(coach.sync.coachTeamName(match.id), 'Falcons');
  stop();
});

// ---- a scorer does not keep the organizer's data --------------------------------------------------

import { OnlineIndex } from '../js/models/OnlineIndex.js';
import { Retention } from '../js/models/Retention.js';

const HOUR = 60 * 60 * 1000;

/** A scorer device holding a match that an organizer assigned, scored to the end. */
const assignedScorer = async ({ finish = true } = {}) => {
  const { server, scorer, match } = world();
  const online = new OnlineIndex({ store: scorer.store });
  online.mark('match', match.id, { as: 'assigned', from: 'Club' });
  score(scorer, match, 2);
  if (finish) {
    match.events.push({ id: 'end-1', t: Date.now(), type: 'endMatch' }); // the end of the match, as a stored event
    scorer.scorer.save(match);
  }
  await scorer.sync.flush('scorer', match.id);
  const last = Math.max(...match.events.map((e) => e.t));
  const retention = (at, extra = {}) => new Retention({ store: scorer.store, matches: scorer.library, online, eventSync: scorer.sync, now: () => at, ...extra });
  return { server, scorer, match, online, last, retention };
};

test('an assigned match is removed from the scorer device once it has ended, been uploaded and the grace time has passed', async () => {
  const { server, scorer, match, online, last, retention } = await assignedScorer();
  assert.deepEqual(retention(last + HOUR - 1).sweep(), [], 'not before the grace time');
  assert.deepEqual(retention(last + HOUR).sweep(), [match.id]);
  assert.equal(scorer.library.info(match.id), null, 'the match info is gone');
  assert.equal(scorer.library.readRecord('scorer', match.id), null, 'and the record');
  assert.equal(online.has('match', match.id), false, 'and its online label');
  assert.equal(scorer.sync.state('scorer', match.id).lastSeq, 0, 'and the sync state');
  assert.equal(server.official.get(match.id).length, 5, 'the server keeps the record: it belongs to the organizer');
});

test('nothing is removed while anything is unsent, refused or still being played', async () => {
  const unsent = await assignedScorer();
  score(unsent.scorer, unsent.match, 1); // a point the server has not seen
  assert.deepEqual(unsent.retention(unsent.last + 10 * HOUR).sweep(), [], 'unsent events stay');
  assert.throws(() => unsent.retention(0).remove(unsent.match.id), /not on the server/);

  const live = await assignedScorer({ finish: false });
  assert.deepEqual(live.retention(live.last + 10 * HOUR).sweep(), [], 'a match that has not ended stays');

  const open = await assignedScorer();
  assert.deepEqual(open.retention(open.last + 10 * HOUR, { isOpen: () => true }).sweep(), [], 'a match on screen stays');
});

test('what is the scorer\'s own is never removed, and neither is anything a reader holds', async () => {
  const mine = await assignedScorer();
  mine.online.forget('match', mine.match.id);
  mine.online.mark('match', mine.match.id, { as: 'owner', club: null });
  assert.deepEqual(mine.retention(mine.last + 10 * HOUR).sweep(), [], 'published by this user');

  const local = await assignedScorer();
  local.online.forget('match', local.match.id);
  assert.deepEqual(local.retention(local.last + 10 * HOUR).sweep(), [], 'a personal local match');

  const { server, scorer, match } = world();
  score(scorer, match, 2);
  match.events.push({ id: 'end-1', t: Date.now(), type: 'endMatch' });
  scorer.scorer.save(match);
  await scorer.sync.flush('scorer', match.id);
  const coach = device(server, COACH);
  coach.library.writeInfo(match.infoJSON());
  await coach.sync.catchUp('scorer', match.id);
  const online = new OnlineIndex({ store: coach.store });
  online.mark('match', match.id, 'assigned');
  const retention = new Retention({ store: coach.store, matches: coach.library, online, eventSync: coach.sync, now: () => Date.now() + 10 * HOUR });
  assert.deepEqual(retention.sweep(), [], 'a coach only read the record: nothing here was uploaded by this device');
});

test('the scorer can remove a fully uploaded organizer match by hand', async () => {
  const { scorer, match, retention, last } = await assignedScorer({ finish: false });
  retention(last).remove(match.id);
  assert.equal(scorer.library.info(match.id), null);
});

import { RemoteMatches } from '../js/models/RemoteMatches.js';
import { ScheduleSync } from '../js/models/ScheduleSync.js';

test('after removal the match is not pulled back, and the scorer can still read it live from the server without storing it', async () => {
  const { server, scorer, match, online, last, retention } = await assignedScorer();
  const rule = retention(last + HOUR);
  rule.sweep();
  assert.equal(rule.isPurged('match', match.id), true);
  assert.deepEqual(rule.purgedIds(), [match.id]);

  // the schedule sync would offer the match again: it must not come back
  const doc = { format: 'volley-keeper-schedule', kind: 'match', item: match.infoJSON(), origin: { mine: false, club: null } };
  const remote = { readOnly: false, list: async () => [{ id: 'f', name: `schedule-match-${match.id}.json` }], read: async () => doc, upload: async () => ({}), update: async () => ({}) };
  await new ScheduleSync({ store: scorer.store, drive: remote, skipPull: (k, id) => rule.isPurged(k, id), onItem: (k, id, i) => online.mark(k, id, i) }).sync();
  assert.equal(scorer.library.info(match.id), null, 'not pulled back');
  assert.equal(online.has('match', match.id), false);

  // reading it live: in memory only
  const before = JSON.stringify(scorer.store.read('vk.matches', []));
  const remoteMatches = new RemoteMatches({ backend: scorer.backend, retention: rule });
  const listed = await remoteMatches.refresh();
  assert.deepEqual(listed.map((m) => m.title), ['Falcons vs Wolves']);
  await remoteMatches.open(match.id);
  const shown = remoteMatches.library.forRole('scorer').get(match.id);
  assert.equal(shown.state.current.score.home, 2, 'the same score, replayed from the server record');
  assert.equal(scorer.library.info(match.id), null, 'the device library still has nothing');
  assert.equal(JSON.stringify(scorer.store.read('vk.matches', [])), before);
  assert.equal(scorer.library.readRecord('scorer', match.id), null);
  assert.equal(server.official.get(match.id).length, 5);
});

test('nothing is listed when signed out or when nothing was removed', async () => {
  const { scorer, retention } = await assignedScorer();
  const none = new RemoteMatches({ backend: scorer.backend, retention: retention(0) });
  assert.deepEqual(await none.refresh(), []);
});
