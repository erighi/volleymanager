import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JsonStore, MemoryStorage } from '../js/core/Storage.js';
import { Repository } from '../js/core/Repository.js';
import { Match } from '../js/models/Match.js';
import { MatchConfig } from '../js/models/MatchConfig.js';
import { MatchLibrary } from '../js/models/MatchLibrary.js';
import { ScheduleSync } from '../js/models/ScheduleSync.js';
import { Team } from '../js/models/Team.js';
import { Tournament } from '../js/models/Tournament.js';
import { begin } from './helpers.js';

/** One shared "Drive folder" that several devices talk to. */
const sharedDrive = () => {
  const files = new Map();
  let n = 0;
  return {
    files,
    list: async () => [...files.entries()].map(([id, f]) => ({ id, name: f.name })),
    read: async (id) => JSON.parse(JSON.stringify(files.get(id).data)),
    upload: async (name, data) => {
      const id = `f${++n}`;
      files.set(id, { name, data: JSON.parse(JSON.stringify(data)) });
      return { id, name };
    },
    update: async (id, data) => {
      files.get(id).data = JSON.parse(JSON.stringify(data));
      return { id };
    },
  };
};

const device = (drive, clock = { t: 1000 }) => {
  const store = new JsonStore(new MemoryStorage());
  const tournaments = new Repository({ store, key: 'vk.tournaments', Model: Tournament });
  const library = new MatchLibrary({ store, roles: ['scorer', 'coach'] });
  const sync = new ScheduleSync({ store, drive, now: () => clock.t });
  return { store, tournaments, library, scorer: library.forRole('scorer'), sync };
};

const newTournament = () => {
  const squad = (name) => Team.fromRoster(name, '1 a\n2 b\n3 c\n4 d\n5 e\n6 f');
  const t = Tournament.create({ name: 'Cup', teamNames: ['A', 'B', 'C'], config: new MatchConfig(), matchups: [[0, 1], [1, 2]], sources: new Map(['A', 'B', 'C'].map((n) => [n, squad(n)])) });
  t.fixtures[0].court = '1';
  return t;
};
const scheduled = (home = 'X', away = 'Y') => Match.create({ config: new MatchConfig(), home: Team.withDefaultRoster(home), away: Team.withDefaultRoster(away), role: 'scorer' });

test('a tournament made on one device appears on another, with its date and court', async () => {
  const drive = sharedDrive();
  const a = device(drive);
  const t = newTournament();
  t.fixtures[0].date = '2026-12-12T10:00';
  a.tournaments.save(t);
  assert.deepEqual((await a.sync.sync()).pushed, { tournaments: 1, matches: 0 });
  const b = device(drive);
  assert.deepEqual((await b.sync.sync()).pulled, { tournaments: 1, matches: 0 });
  const got = b.tournaments.get(t.id);
  assert.equal(got.fixtures[0].court, '1');
  assert.equal(got.fixtures[0].date, '2026-12-12T10:00');
  assert.equal(got.teams.length, 3);
});

test('the later change wins, and an unchanged sync moves nothing', async () => {
  const drive = sharedDrive();
  const clock = { t: 1000 };
  const a = device(drive, clock);
  const t = newTournament();
  a.tournaments.save(t);
  await a.sync.sync();
  const b = device(drive, clock);
  await b.sync.sync();
  assert.deepEqual(await b.sync.sync(), { pulled: { tournaments: 0, matches: 0 }, pushed: { tournaments: 0, matches: 0 }, rejected: [] });
  await new Promise((r) => setTimeout(r, 5));
  const edit = b.tournaments.get(t.id);
  edit.fixtures[1].court = '2';
  b.tournaments.save(edit); // later than A's copy
  await b.sync.sync();
  await a.sync.sync();
  assert.equal(a.tournaments.get(t.id).fixtures[1].court, '2');
});

test('a fixture keeps the match this device started for it', async () => {
  const drive = sharedDrive();
  const a = device(drive);
  const t = newTournament();
  a.tournaments.save(t);
  const started = begin(Match.create({ config: t.config, home: t.team(t.fixtures[0].homeId), away: t.team(t.fixtures[0].awayId), tournamentId: t.id, fixtureId: t.fixtures[0].id, role: 'scorer' }));
  a.scorer.create(started);
  const stored = a.tournaments.get(t.id);
  stored.fixtures[0].matchId = started.id;
  a.tournaments.save(stored);
  await a.sync.sync();
  const b = device(drive);
  await b.sync.sync();
  assert.equal(b.tournaments.get(t.id).fixtures[0].matchId, null, 'match ids are per device');
  await new Promise((r) => setTimeout(r, 5));
  const edit = b.tournaments.get(t.id);
  edit.fixtures[1].date = '2026-12-13T09:00';
  b.tournaments.save(edit);
  await b.sync.sync();
  await a.sync.sync();
  assert.equal(a.tournaments.get(t.id).fixtures[0].matchId, started.id);
  assert.equal(a.tournaments.get(t.id).fixtures[1].date, '2026-12-13T09:00');
});

test('scheduled matches travel; started and tournament matches do not', async () => {
  const drive = sharedDrive();
  const a = device(drive);
  const plan = scheduled('Plan', 'Ned');
  a.scorer.create(plan);
  const live = begin(scheduled('Live', 'Now'));
  a.scorer.create(live);
  assert.deepEqual((await a.sync.sync()).pushed.matches, 1);
  const b = device(drive);
  assert.equal((await b.sync.sync()).pulled.matches, 1);
  assert.deepEqual(b.library.infos().map((i) => i.id), [plan.id]);
  assert.equal(b.scorer.get(plan.id).home.name, 'Plan');
});

test('a started match is never overwritten by the schedule', async () => {
  const drive = sharedDrive();
  const a = device(drive);
  const m = scheduled('P', 'Q');
  a.scorer.create(m);
  await a.sync.sync();
  const b = device(drive);
  await b.sync.sync();
  const mine = b.scorer.get(m.id);
  begin(mine);
  b.scorer.save(mine);
  await new Promise((r) => setTimeout(r, 5));
  const edited = a.scorer.get(m.id);
  edited.details = edited.details.with({ court: '9' });
  a.scorer.saveInfo(edited);
  await a.sync.sync();
  await b.sync.sync();
  assert.equal(b.scorer.get(m.id).details.court, '', 'the started copy is left alone');
  assert.ok(b.scorer.get(m.id).events.length > 0);
});

test('a broken file in the folder is skipped', async () => {
  const drive = sharedDrive();
  await drive.upload('schedule-tournament-x.json', { nonsense: true });
  const a = device(drive);
  assert.deepEqual((await a.sync.sync()).pulled, { tournaments: 0, matches: 0 });
  assert.ok(a.sync.lastSync);
});

// ---- integrity ----------------------------------------------------------------------------
import { Integrity } from '../js/core/Integrity.js';

const protectedDevice = (drive, passphrase = null) => {
  const d = device(drive);
  const integrity = new Integrity({ store: d.store });
  if (passphrase) integrity.setPassphrase(passphrase);
  d.sync = new ScheduleSync({ store: d.store, drive, integrity });
  return d;
};

test('schedule files carry a checksum and a signature, and a hand edit is ignored', async () => {
  const drive = sharedDrive();
  const a = protectedDevice(drive, 'club passphrase 1');
  const t = newTournament();
  a.tournaments.save(t);
  await a.sync.sync();
  const file = [...drive.files.values()][0];
  assert.ok(file.data.integrity.sha256 && file.data.integrity.hmac);
  file.data.item.name = 'Edited by hand';
  const b = protectedDevice(drive, 'club passphrase 1');
  const result = await b.sync.sync();
  assert.equal(result.pulled.tournaments, 0);
  assert.equal(result.rejected.length, 1);
  assert.equal(b.tournaments.all().length, 0);
});

test('the tampered file is replaced by a device that holds the real plan', async () => {
  const drive = sharedDrive();
  const a = protectedDevice(drive, 'club passphrase 1');
  const t = newTournament();
  a.tournaments.save(t);
  await a.sync.sync();
  [...drive.files.values()][0].data.item.name = 'Edited by hand';
  await a.sync.sync();
  const b = protectedDevice(drive, 'club passphrase 1');
  assert.equal((await b.sync.sync()).pulled.tournaments, 1);
  assert.equal(b.tournaments.get(t.id).name, 'Cup');
});

test('a device with the wrong passphrase, or none, neither reads nor overwrites the signed files', async () => {
  const drive = sharedDrive();
  const a = protectedDevice(drive, 'club passphrase 1');
  const t = newTournament();
  a.tournaments.save(t);
  await a.sync.sync();
  const before = JSON.stringify([...drive.files.values()]);
  for (const other of [protectedDevice(drive, 'different passphrase'), protectedDevice(drive)]) {
    other.tournaments.save(t); // it even has a copy of its own
    const result = await other.sync.sync();
    assert.equal(result.rejected.length, 1);
    assert.equal(JSON.stringify([...drive.files.values()]), before);
  }
});

test('setting a passphrase re-signs the files this device holds', async () => {
  const drive = sharedDrive();
  const a = protectedDevice(drive);
  const t = newTournament();
  a.tournaments.save(t);
  await a.sync.sync();
  assert.equal([...drive.files.values()][0].data.integrity.hmac, undefined);
  const again = protectedDevice(drive, 'club passphrase 1');
  again.store.write('vk.tournaments', a.store.read('vk.tournaments'));
  await again.sync.sync();
  assert.ok([...drive.files.values()][0].data.integrity.hmac);
});
