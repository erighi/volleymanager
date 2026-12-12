import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JsonStore, MemoryStorage } from '../js/core/Storage.js';
import { OnlineIndex, originLabel } from '../js/models/OnlineIndex.js';
import { ScheduleSync } from '../js/models/ScheduleSync.js';

const index = () => new OnlineIndex({ store: new JsonStore(new MemoryStorage()), now: () => 42 });

test('items are local until something links them to the server', () => {
  const online = index();
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.deepEqual(online.split('match', items), { local: items, online: [] });
  online.mark('match', 'b', 'assigned');
  const { local, online: linked } = online.split('match', items);
  assert.deepEqual(local.map((i) => i.id), ['a', 'c']);
  assert.deepEqual(linked.map((i) => i.id), ['b']);
  assert.equal(online.has('tournament', 'b'), false, 'matches and tournaments are kept apart');
});

test('a stronger relation is never replaced by a weaker one, and the index says when it changed', () => {
  const online = index();
  const changes = [];
  online.on('change', (e) => changes.push(e));
  assert.equal(online.mark('match', 'a', 'spectator'), true);
  assert.equal(online.mark('match', 'a', { as: 'assigned', from: 'Club X' }), true);
  assert.equal(online.mark('match', 'a', { as: 'owner', club: null }), true);
  assert.equal(online.mark('match', 'a', 'assigned'), false);
  assert.equal(online.mark('match', 'a', { as: 'owner', club: 'Club X' }), false, 'personal or club is fixed once published');
  assert.equal(online.as('match', 'a'), 'owner');
  assert.equal(online.clubOf('match', 'a'), null);
  assert.equal(changes.length, 3);
});

test('online items are grouped: personal, each club, assigned, watching, and never mixed', () => {
  const online = index();
  online.mark('match', 'p1', { as: 'owner', club: null });
  online.mark('match', 'c1', { as: 'owner', club: 'Volley Club' });
  online.mark('match', 'c2', { as: 'owner', club: 'Other Club' });
  online.mark('match', 'c3', { as: 'owner', club: 'Volley Club' });
  online.mark('match', 'a1', { as: 'assigned', from: 'Volley Club' });
  online.mark('match', 'w1', 'spectator');
  const items = ['w1', 'a1', 'c3', 'c2', 'c1', 'p1', 'local'].map((id) => ({ id }));
  const groups = online.groups('match', items);
  assert.deepEqual(groups.map((g) => [g.title, g.items.map((i) => i.id).sort()]), [
    ['Personal', ['p1']],
    ['Club · Other Club', ['c2']],
    ['Club · Volley Club', ['c1', 'c3']],
    ['Assigned to you', ['a1']],
    ['Watching', ['w1']],
  ]);
  assert.equal(groups.flatMap((g) => g.items).some((i) => i.id === 'local'), false, 'local items are in no online group');
  assert.equal(originLabel(online.get('match', 'a1')), 'Assigned · Volley Club');
  assert.equal(originLabel(online.get('match', 'c1')), 'Club · Volley Club');
  assert.equal(originLabel(online.get('match', 'p1')), 'Personal');
});

test('forget puts an item back among the local ones without deleting it', () => {
  const online = index();
  online.mark('tournament', 't1', 'assigned');
  online.forget('tournament', 't1');
  assert.equal(online.has('tournament', 't1'), false);
  assert.equal(online.split('tournament', [{ id: 't1' }]).local.length, 1);
});

test('the index survives a restart', () => {
  const store = new JsonStore(new MemoryStorage());
  new OnlineIndex({ store }).mark('match', 'a', 'assigned');
  assert.equal(new OnlineIndex({ store }).has('match', 'a'), true);
});

test('schedule sync on the server labels what exists there; the Drive sync labels nothing', async () => {
  const doc = { format: 'volley-keeper-schedule', kind: 'match', item: { id: 'm1', updatedAt: 5, home: { name: 'A' }, away: { name: 'B' } } };
  const remote = { readOnly: true, list: async () => [{ id: 'f1', name: 'schedule-match-m1.json' }], read: async () => doc, upload: async () => ({}), update: async () => ({}) };
  const store = new JsonStore(new MemoryStorage());
  const online = new OnlineIndex({ store });
  await new ScheduleSync({ store, drive: remote, onItem: (kind, id, info) => online.mark(kind, id, info) }).sync();
  assert.equal(online.as('match', 'm1'), 'assigned', 'received from the server: online, and not yours');

  const store2 = new JsonStore(new MemoryStorage());
  const online2 = new OnlineIndex({ store: store2 });
  await new ScheduleSync({ store: store2, drive: remote }).sync();
  assert.equal(online2.has('match', 'm1'), false, 'a plain sync with no index changes nothing');
});

test('a local match pushed to the server becomes online, one that is not pushed stays local', async () => {
  const uploads = [];
  const server = { readOnly: false, list: async () => [], read: async () => null, upload: async (name) => (uploads.push(name), { id: name }), update: async () => ({}) };
  const store = new JsonStore(new MemoryStorage());
  store.write('vk.matches', [{ id: 'pushed', createdAt: 1, home: {}, away: {} }]);
  const online = new OnlineIndex({ store });
  await new ScheduleSync({ store, drive: server, onItem: (k, id, info) => online.mark(k, id, info) }).sync();
  assert.deepEqual(uploads, ['schedule-match-pushed.json']);
  assert.equal(online.as('match', 'pushed'), 'owner');
  const readOnly = new OnlineIndex({ store: new JsonStore(new MemoryStorage()) });
  const store2 = new JsonStore(new MemoryStorage());
  store2.write('vk.matches', [{ id: 'mine', createdAt: 1, home: {}, away: {} }]);
  await new ScheduleSync({ store: store2, drive: { ...server, readOnly: true }, onItem: (k, id, info) => readOnly.mark(k, id, info) }).sync();
  assert.equal(readOnly.has('match', 'mine'), false, 'a role that cannot publish keeps its match local');
});

test('with a push filter, only published items leave the device', async () => {
  const uploads = [];
  const server = { readOnly: false, list: async () => [], read: async () => null, upload: async (name) => (uploads.push(name), { id: name }), update: async () => ({}) };
  const store = new JsonStore(new MemoryStorage());
  store.write('vk.matches', [{ id: 'local-one', createdAt: 1, home: {}, away: {} }, { id: 'published-one', createdAt: 2, home: {}, away: {} }]);
  store.write('vk.tournaments', [{ id: 'local-t', name: 'Mine', fixtures: [], teams: [], createdAt: 1 }]);
  const online = new OnlineIndex({ store });
  online.mark('match', 'published-one', { as: 'owner', club: 'Volley Club' });
  await new ScheduleSync({ store, drive: server, canPush: (k, id) => online.has(k, id), clubOf: (k, id) => online.clubOf(k, id), onItem: (k, id, info) => online.mark(k, id, info) }).sync();
  assert.deepEqual(uploads, ['schedule-match-published-one.json']);
  assert.equal(online.has('match', 'local-one'), false, 'untouched local match stays local');
  assert.equal(online.has('tournament', 'local-t'), false);
});

test('what you own on the server is yours online; what others own is assigned, with its club', async () => {
  const docs = {
    mine: { format: 'volley-keeper-schedule', kind: 'match', item: { id: 'mine', updatedAt: 5, home: {}, away: {} }, origin: { mine: true, club: 'Volley Club' } },
    theirs: { format: 'volley-keeper-schedule', kind: 'match', item: { id: 'theirs', updatedAt: 5, home: {}, away: {} }, origin: { mine: false, club: 'Other Club' } },
  };
  const remote = { readOnly: false, list: async () => Object.keys(docs).map((id) => ({ id, name: `schedule-match-${id}.json` })), read: async (id) => docs[id], upload: async () => ({}), update: async () => ({}) };
  const store = new JsonStore(new MemoryStorage());
  const online = new OnlineIndex({ store });
  await new ScheduleSync({ store, drive: remote, canPush: () => false, onItem: (k, id, info) => online.mark(k, id, info) }).sync();
  assert.deepEqual([online.get('match', 'mine').as, online.clubOf('match', 'mine')], ['owner', 'Volley Club']);
  assert.deepEqual([online.get('match', 'theirs').as, online.get('match', 'theirs').from], ['assigned', 'Other Club']);
});

test('a published item carries its club in the document that is uploaded', async () => {
  const docs = [];
  const server = { readOnly: false, list: async () => [], read: async () => null, upload: async (name, doc) => (docs.push(doc), { id: name }), update: async () => ({}) };
  const store = new JsonStore(new MemoryStorage());
  store.write('vk.matches', [{ id: 'm', createdAt: 1, home: {}, away: {} }]);
  const online = new OnlineIndex({ store });
  online.mark('match', 'm', { as: 'owner', club: 'Volley Club' });
  await new ScheduleSync({ store, drive: server, canPush: (k, id) => online.has(k, id), clubOf: (k, id) => online.clubOf(k, id) }).sync();
  assert.equal(docs[0].club, 'Volley Club');
  assert.equal(docs[0].item.id, 'm');
});
