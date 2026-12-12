import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DriveError, GoogleDrive } from '../js/core/GoogleDrive.js';
import { JsonStore, MemoryStorage } from '../js/core/Storage.js';

/** A tiny fake of the Drive API: folders and files in memory, tokens checked. */
const fakeDrive = ({ expireFirstToken = false } = {}) => {
  const files = [];
  const calls = [];
  let tokens = 0;
  let valid = null;
  const reply = (status, body) => ({ ok: status < 300, status, json: async () => body });
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, init });
    if (init.headers.Authorization !== `Bearer ${valid}`) return reply(401, { error: { message: 'bad token' } });
    const u = new URL(url);
    if (u.pathname === '/drive/v3/files' && init.method === 'POST') {
      const meta = JSON.parse(init.body);
      const file = { id: `f${files.length + 1}`, name: meta.name, mimeType: meta.mimeType, parents: [], trashed: false };
      files.push(file);
      return reply(200, { id: file.id });
    }
    if (u.pathname === '/upload/drive/v3/files') {
      const [meta, content] = init.body.split(/--vk\w+/).filter((p) => p.includes('Content-Type')).map((p) => p.split('\r\n\r\n')[1].trim());
      const m = JSON.parse(meta);
      const file = { id: `f${files.length + 1}`, name: m.name, parents: m.parents, content, createdTime: `2026-12-10T10:0${files.length}:00Z`, trashed: false };
      files.push(file);
      return reply(200, { id: file.id, name: file.name });
    }
    if (u.pathname === '/drive/v3/files') {
      const q = u.searchParams.get('q');
      const parent = q.match(/'(\w+)' in parents/)?.[1];
      const name = q.match(/name='([^']+)'/)?.[1];
      const list = files.filter((f) => !f.trashed && (parent ? f.parents.includes(parent) : f.name === name && f.mimeType));
      return reply(200, { files: list.reverse() });
    }
    const id = u.pathname.split('/').pop();
    const file = files.find((f) => f.id === id);
    if (!file) return reply(404, { error: { message: 'not found' } });
    if (u.searchParams.get('alt') === 'media') return { ok: true, status: 200, json: async () => JSON.parse(file.content) };
    return reply(200, { id: file.id, trashed: file.trashed });
  };
  const authorize = async () => {
    tokens += 1;
    valid = `t${tokens}`;
    return valid;
  };
  if (expireFirstToken) authorize.expire = () => (valid = 'expired');
  return { files, calls, fetchImpl, authorize, get tokens() { return tokens; }, expire: () => (valid = 'expired') };
};

const make = (fake) => {
  const store = new JsonStore(new MemoryStorage());
  const drive = new GoogleDrive({ store, fetchImpl: fake.fetchImpl, authorize: fake.authorize });
  drive.configure({ clientId: 'abc.apps.googleusercontent.com', folderName: 'Volley backups' });
  return { drive, store };
};

test('connecting needs a client id', async () => {
  const fake = fakeDrive();
  const drive = new GoogleDrive({ store: new JsonStore(new MemoryStorage()), fetchImpl: fake.fetchImpl, authorize: fake.authorize });
  assert.equal(drive.isConfigured, false);
  await assert.rejects(() => drive.connect(), DriveError);
});

test('connect signs in and creates the folder once, then reuses it', async () => {
  const fake = fakeDrive();
  const { drive, store } = make(fake);
  const id = await drive.connect();
  assert.equal(drive.isConnected, true);
  assert.equal(fake.files.filter((f) => f.name === 'Volley backups').length, 1);
  assert.equal(store.read('vk.drive').folderId, id);
  await drive.connect();
  assert.equal(fake.files.length, 1);
});

test('an existing folder with that name is found, not duplicated', async () => {
  const fake = fakeDrive();
  const a = make(fake);
  await a.drive.connect();
  const b = make(fake); // another device, same Drive
  await b.drive.connect();
  assert.equal(fake.files.length, 1);
});

test('upload, list newest first, and read back', async () => {
  const fake = fakeDrive();
  const { drive } = make(fake);
  await drive.connect();
  await drive.upload('one.json', { n: 1, text: 'héllo "quoted"' });
  const second = await drive.upload('two.json', { n: 2 });
  const list = await drive.list();
  assert.deepEqual(list.map((f) => f.name), ['two.json', 'one.json']);
  assert.deepEqual(await drive.read(second.id), { n: 2 });
  assert.deepEqual(await drive.read(list[1].id), { n: 1, text: 'héllo "quoted"' });
});

test('an expired token signs in again once and carries on', async () => {
  const fake = fakeDrive();
  const { drive } = make(fake);
  await drive.connect();
  fake.expire();
  await drive.upload('a.json', { ok: true });
  assert.equal(fake.tokens, 2);
});

test('a folder deleted in Drive is made again', async () => {
  const fake = fakeDrive();
  const { drive } = make(fake);
  await drive.connect();
  fake.files[0].trashed = true;
  await drive.upload('a.json', {});
  assert.equal(fake.files.filter((f) => f.name === 'Volley backups' && !f.trashed).length, 1);
});

test('changing the client id forgets the folder; disconnect drops the session', async () => {
  const fake = fakeDrive();
  const { drive } = make(fake);
  await drive.connect();
  drive.configure({ clientId: 'other' });
  assert.equal(drive.hasFolder, false);
  assert.equal(drive.isConnected, false);
  await drive.connect();
  drive.disconnect();
  assert.equal(drive.isConnected, false);
  assert.equal(drive.hasFolder, false);
});

test('network and API errors become readable DriveErrors', async () => {
  const { drive } = make({ fetchImpl: async () => { throw new TypeError('offline'); }, authorize: async () => 't' });
  await assert.rejects(() => drive.connect(), /Could not reach Google Drive/);
  const denied = make({ fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({ error: { message: 'quota' } }) }), authorize: async () => 't' });
  await assert.rejects(() => denied.drive.connect(), /403: quota/);
});
