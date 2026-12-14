import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Backend, BackendError, isAuthLink, rowToEvent, toBackendError } from '../js/core/Backend.js';
import { Repository } from '../js/core/Repository.js';
import { JsonStore, MemoryStorage } from '../js/core/Storage.js';
import { Match } from '../js/models/Match.js';
import { MatchConfig } from '../js/models/MatchConfig.js';
import { MatchLibrary } from '../js/models/MatchLibrary.js';
import { ScheduleSync } from '../js/models/ScheduleSync.js';
import { Team } from '../js/models/Team.js';
import { Tournament } from '../js/models/Tournament.js';

const UID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const ANON = `${b64({ alg: 'HS256' })}.${b64({ role: 'anon' })}.sig`;
const SERVICE = `${b64({ alg: 'HS256' })}.${b64({ role: 'service_role' })}.sig`;

/** A small fake of the supabase-js client: shared tables, a query builder, rpc stubs, auth. */
const fakeServer = () => ({ tables: { tournaments: [], matches: [], profiles: [], coach_assignments: [] }, rpc: {}, calls: [] });

const fakeClient = (server, { userId = null, offline = false, failWith = null } = {}) => {
  const builder = (table) => {
    const q = { table, filters: [], op: 'select', values: null, order: null, limit: null };
    const run = async () => {
      server.calls.push({ table, op: q.op, filters: q.filters, values: q.values });
      if (offline) throw new TypeError('Failed to fetch');
      if (failWith) return { error: failWith };
      const rows = (server.tables[table] ??= []);
      const keep = (r) => q.filters.every(([kind, col, val]) => (kind === 'eq' ? r[col] === val : kind === 'neq' ? r[col] !== val : kind === 'in' ? val.includes(r[col]) : r[col] > val));
      if (q.op === 'insert') {
        const row = { ...q.values };
        rows.push(row);
        return { data: [row], error: null };
      }
      if (q.op === 'update') {
        const hit = rows.filter(keep);
        hit.forEach((r) => Object.assign(r, q.values));
        return { data: hit, error: null };
      }
      let hit = rows.filter(keep);
      if (q.order) hit = [...hit].sort((a, b) => (a[q.order] > b[q.order] ? 1 : -1));
      if (q.limit) hit = hit.slice(0, q.limit);
      return { data: hit, error: null };
    };
    const api = {
      select: () => api,
      insert: (v) => ((q.op = 'insert'), (q.values = v), api),
      update: (v) => ((q.op = 'update'), (q.values = v), api),
      eq: (c, v) => (q.filters.push(['eq', c, v]), api),
      neq: (c, v) => (q.filters.push(['neq', c, v]), api),
      in: (c, vs) => (q.filters.push(['in', c, vs]), api),
      gt: (c, v) => (q.filters.push(['gt', c, v]), api),
      order: (c) => ((q.order = c), api),
      limit: (n) => ((q.limit = n), api),
      maybeSingle: async () => {
        const r = await run();
        return r.error ? r : { data: r.data?.[0] ?? null, error: null };
      },
      then: (ok, bad) => run().then(ok, bad),
    };
    return api;
  };
  return {
    from: builder,
    rpc: async (name, args) => {
      server.calls.push({ rpc: name, args });
      if (offline) throw new TypeError('Failed to fetch');
      if (failWith) return { error: failWith };
      return server.rpc[name]?.(args) ?? { data: [], error: null };
    },
    auth: {
      getSession: async () => ({ data: { session: userId ? { user: { id: userId } } : null } }),
      signInWithPassword: async () => ({ data: {}, error: null }),
      signInWithOtp: async (a) => ((server.otp = a), { data: {}, error: null }),
      verifyOtp: async (a) => ((server.verify = a), { data: {}, error: null }),
      setSession: async (a) => ((server.session = a), { data: {}, error: null }),
      exchangeCodeForSession: async (code) => ((server.exchanged = code), { data: {}, error: null }),
      signOut: async () => ({ error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
  };
};

const backend = (server, user = {}, store = new JsonStore(new MemoryStorage())) => {
  const b = new Backend({ store, clientFactory: async () => fakeClient(server, user) });
  b.configure({ url: 'https://abcd.supabase.co/', anonKey: ANON });
  return b;
};

// ---- configuration -------------------------------------------------------------------------

test('configuration keeps the URL and the public key, and refuses a service_role key', () => {
  const store = new JsonStore(new MemoryStorage());
  const b = new Backend({ store, clientFactory: async () => ({}) });
  assert.equal(b.isConfigured, false);
  assert.throws(() => b.configure({ url: 'http://insecure.example', anonKey: ANON }), /https/);
  assert.throws(() => b.configure({ url: 'https://abcd.supabase.co', anonKey: SERVICE }), /service_role/);
  assert.throws(() => b.configure({ url: 'https://abcd.supabase.co', anonKey: 'sb_secret_abc' }), /service_role/);
  b.configure({ url: 'https://abcd.supabase.co/', anonKey: ANON });
  assert.equal(b.url, 'https://abcd.supabase.co');
  assert.equal(b.isConfigured, true);
  assert.match(b.deviceId, /^d-/);
  assert.equal(new Backend({ store }).deviceId, b.deviceId, 'the device id is stable');
  assert.equal(JSON.stringify(store.read('vk.backend')).includes('service_role'), false);
});

test('nothing works before it is configured, and says what to do', async () => {
  const b = new Backend({ store: new JsonStore(new MemoryStorage()), clientFactory: async () => ({}) });
  await assert.rejects(() => b.client(), /project URL/);
  assert.equal(await b.session(), null);
  assert.equal(b.canSync, false);
});

// ---- errors ----------------------------------------------------------------------------------

test('errors are sorted into what to do about them', () => {
  assert.equal(toBackendError(new TypeError('Failed to fetch')).kind, 'offline');
  assert.equal(toBackendError({ message: 'x', status: 503 }).kind, 'offline');
  assert.equal(toBackendError({ message: 'not authenticated', code: '28000' }).kind, 'auth');
  assert.equal(toBackendError({ message: 'JWT expired', code: 'PGRST301', status: 401 }).kind, 'auth');
  assert.equal(toBackendError({ message: 'you are not the scorer', code: '42501' }).kind, 'denied');
  assert.equal(toBackendError({ message: 'batch too large', code: '54000' }).kind, 'invalid');
  assert.equal(toBackendError(new BackendError('x', { kind: 'denied' })).kind, 'denied');
  assert.equal(new BackendError('x', { kind: 'offline' }).transient, true);
  assert.equal(new BackendError('x', { kind: 'denied' }).transient, false);
});

// ---- events ------------------------------------------------------------------------------------

test('pushEvents calls the official or the coach function with the device id and maps each answer', async () => {
  const server = fakeServer();
  server.rpc.push_official_events = () => ({ data: [{ ev_id: 'a', outcome: 'accepted', ev_seq: 1, reason: null }, { ev_id: 'b', outcome: 'rejected', ev_seq: null, reason: 'type_not_allowed' }], error: null });
  const b = backend(server, { userId: UID(1) });
  const out = await b.pushEvents('official', { matchId: UID(9), events: [{ id: 'a', type: 'point', t: 1 }, { id: 'b', type: 'note', t: 2 }] });
  assert.deepEqual(out, [{ id: 'a', outcome: 'accepted', seq: 1, reason: null }, { id: 'b', outcome: 'rejected', seq: null, reason: 'type_not_allowed' }]);
  const call = server.calls.find((c) => c.rpc === 'push_official_events');
  assert.deepEqual(Object.keys(call.args).sort(), ['p_device', 'p_events', 'p_match']);
  assert.equal(call.args.p_device, b.deviceId);
  await b.pushEvents('coach', { matchId: UID(9), teamId: UID(5), events: [] });
  assert.equal(server.calls.at(-1).rpc, 'push_coach_events');
  assert.equal(server.calls.at(-1).args.p_team, UID(5));
});

test('a refused or unreachable call throws a BackendError of the right kind', async () => {
  const refused = backend(fakeServer(), { failWith: { message: 'you are not the scorer of this match', code: '42501' } });
  await assert.rejects(() => refused.pushEvents('official', { matchId: UID(1), events: [] }), (e) => e instanceof BackendError && e.kind === 'denied');
  const down = backend(fakeServer(), { offline: true });
  await assert.rejects(() => down.pushEvents('official', { matchId: UID(1), events: [] }), (e) => e.kind === 'offline' && e.transient);
});

test('fetchEvents asks for rows after a sequence and rebuilds the events as the app stores them', async () => {
  const server = fakeServer();
  server.tables.official_events = [
    { match_id: UID(1), seq: 1, event_id: 'e1', type: 'toss', t: 10, payload: { winner: 'home' } },
    { match_id: UID(1), seq: 2, event_id: 'e2', type: 'point', t: 20, payload: { side: 'away' } },
    { match_id: UID(2), seq: 1, event_id: 'x', type: 'point', t: 5, payload: {} },
  ];
  const rows = await backend(server, { userId: UID(1) }).fetchEvents('official', { matchId: UID(1), after: 1 });
  assert.deepEqual(rows, [{ seq: 2, event: { side: 'away', id: 'e2', type: 'point', t: 20 } }]);
  assert.deepEqual(rowToEvent({ seq: '3', event_id: 'q', type: 'sub', t: '7', payload: { side: 'home' } }), { seq: 3, event: { side: 'home', id: 'q', type: 'sub', t: 7 } });
});

test('spectator calls go by token only', async () => {
  const server = fakeServer();
  server.rpc.spectator_match = () => ({ data: [{ match_id: UID(1), status: 'live', public_info: { home: { name: 'A' } } }], error: null });
  server.rpc.spectator_events = () => ({ data: [{ seq: 4, event_id: 'e', type: 'point', t: 1, payload: { side: 'home' } }], error: null });
  const b = backend(server); // no session
  assert.deepEqual(await b.spectatorMatch('tok'), { matchId: UID(1), status: 'live', publicInfo: { home: { name: 'A' } } });
  assert.equal((await b.spectatorEvents('tok', { after: 3 }))[0].seq, 4);
  assert.deepEqual(server.calls.find((c) => c.rpc === 'spectator_events').args, { p_token: 'tok', p_after: 3, p_limit: 500 });
});

// ---- profile and role -------------------------------------------------------------------------------

test('the profile (role, teams) is cached so the role routing works offline', async () => {
  const server = fakeServer();
  server.tables.profiles = [{ user_id: UID(1), role: 'coach', team_id: UID(5), display_name: 'Sam' }];
  server.tables.coach_assignments = [{ user_id: UID(1), team_id: UID(5) }, { user_id: UID(1), team_id: UID(6) }];
  server.tables.teams = [{ id: UID(5), name: 'Falcons' }, { id: UID(99), name: 'Not mine' }];
  const store = new JsonStore(new MemoryStorage());
  const b = backend(server, { userId: UID(1) }, store);
  const profile = await b.refreshProfile();
  assert.deepEqual(profile, { userId: UID(1), role: 'coach', teamId: UID(5), displayName: 'Sam', teams: [UID(5), UID(6)], teamNames: { [UID(5)]: 'Falcons' }, club: null });
  const later = new Backend({ store, clientFactory: async () => fakeClient(server, { offline: true }) });
  assert.equal(later.role, 'coach', 'known before any network call');
  assert.equal(later.canSync, true);
});

test('signed in but without a role: a clear message and no cached role', async () => {
  const server = fakeServer();
  const b = backend(server, { userId: UID(7) });
  await assert.rejects(() => b.refreshProfile(), /has not given you a role/);
  assert.equal(b.role, null);
});

test('email code sign-in only works for existing users', async () => {
  const server = fakeServer();
  const b = backend(server, { userId: null });
  await b.sendCode(' a@b.c ');
  assert.equal(server.otp.email, 'a@b.c');
  assert.equal(server.otp.options.shouldCreateUser, false, 'only for people who already have an account');
  await b.verifyCode('a@b.c', ' 123456 ').catch(() => {});
  assert.deepEqual(server.verify, { email: 'a@b.c', token: '123456', type: 'email' });
});

// ---- schedule through the backend (the Drive shape) --------------------------------------------------------

const scheduleDevice = (server, user, role) => {
  const store = new JsonStore(new MemoryStorage());
  const b = backend(server, user, store);
  b.store.write('vk.backend', { ...store.read('vk.backend'), profile: { userId: user.userId, role, teams: [] } });
  const reread = new Backend({ store, clientFactory: async () => fakeClient(server, user) });
  const library = new MatchLibrary({ store, roles: ['scorer', 'coach'] });
  const tournaments = new Repository({ store, key: 'vk.tournaments', Model: Tournament });
  return { backend: reread, store, library, tournaments, sync: new ScheduleSync({ store, drive: reread, roles: ['scorer'], notify: [library, tournaments] }) };
};

const planned = (id) => ({
  id,
  config: new MatchConfig({ name: 'Cup', bestOf: 3, setPoints: 25 }).toJSON(),
  home: Team.fromRoster('Falcons', '1 A\n2 B\n3 C\n4 D\n5 E\n6 F').toJSON(),
  away: Team.fromRoster('Wolves', '11 K\n12 L\n13 M\n14 N\n15 O\n16 P').toJSON(),
  createdAt: 1000,
  tournamentId: null,
  fixtureId: null,
  details: {},
  updatedAt: 5000,
});

test('ScheduleSync runs on the backend unchanged: a planned match reaches another device', async () => {
  const server = fakeServer();
  const a = scheduleDevice(server, { userId: UID(1) }, 'scorer');
  const b = scheduleDevice(server, { userId: UID(2) }, 'scorer');
  a.library.writeInfo(planned(UID(40)));
  const first = await a.sync.sync();
  assert.equal(first.pushed.matches, 1);
  const row = server.tables.matches[0];
  assert.equal(row.id, UID(40));
  assert.equal(row.scorer_id, UID(1), 'the scorer who planned it owns it');
  assert.equal(row.status, 'scheduled');
  const second = await b.sync.sync();
  assert.equal(second.pulled.matches, 1);
  assert.equal(b.library.info(UID(40)).home.name, 'Falcons');
});

test('a coach only pulls: the schedule is read-only for roles that cannot write it', async () => {
  const server = fakeServer();
  const scorer = scheduleDevice(server, { userId: UID(1) }, 'scorer');
  scorer.library.writeInfo(planned(UID(41)));
  await scorer.sync.sync();
  const coach = scheduleDevice(server, { userId: UID(3) }, 'coach');
  coach.library.writeInfo(planned(UID(42))); // a match the coach made on their own device
  const result = await coach.sync.sync();
  assert.equal(result.pulled.matches, 1);
  assert.equal(result.pushed.matches, 0);
  assert.equal(server.tables.matches.some((m) => m.id === UID(42)), false);
});

test('the tournament plan travels with its owner and the server keeps the newer copy', async () => {
  const server = fakeServer();
  const a = scheduleDevice(server, { userId: UID(1) }, 'scorer');
  a.store.write('vk.tournaments', [{ id: UID(60), name: 'Open', fixtures: [], updatedAt: 5000, createdAt: 1 }]);
  await a.sync.sync();
  assert.equal(server.tables.tournaments[0].owner, UID(1));
  assert.equal(new Date(server.tables.tournaments[0].updated_at).getTime(), 5000);
  const doc = await a.backend.read(`schedule-tournament-${UID(60)}.json`);
  assert.deepEqual([doc.format, doc.kind, doc.item.name], ['volley-keeper-schedule', 'tournament', 'Open']);
});

test('names that are not schedule entries are refused', async () => {
  const b = backend(fakeServer(), { userId: UID(1) });
  await assert.rejects(() => b.read('volley-keeper-scorer-backup.json'), /Not a schedule entry/);
  await assert.rejects(() => b.read('schedule-match-not-a-uuid.json'), /Not a schedule entry/);
});

// ---- sign-in links -------------------------------------------------------------------------------

test('a link from a Supabase email is recognised, an app link is not', () => {
  const app = 'https://club.example/volley/';
  assert.equal(isAuthLink(`${app}#access_token=a&refresh_token=b&type=invite`), true);
  assert.equal(isAuthLink(`${app}?code=abc`), true);
  assert.equal(isAuthLink(`${app}?token_hash=h&type=email`), true);
  assert.equal(isAuthLink(`${app}#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid`), true);
  assert.equal(isAuthLink(`${app}#/watch/sometoken`), false, 'a spectator link is the app\'s own');
  assert.equal(isAuthLink(`${app}#/scorer/match/123`), false);
  assert.equal(isAuthLink(app), false);
  assert.equal(isAuthLink('not a url'), false);
});

test('opening the link signs in: tokens in the address, a code, or a token hash', async () => {
  const server = fakeServer();
  server.tables.profiles = [{ user_id: UID(1), role: 'user', team_id: null, display_name: 'Sam' }];
  const b = backend(server, { userId: UID(1) });
  const app = 'https://club.example/volley/';
  assert.equal((await b.completeFromUrl(`${app}#access_token=AT&refresh_token=RT&type=invite`)).status, 'signedIn');
  assert.deepEqual(server.session, { access_token: 'AT', refresh_token: 'RT' });
  assert.equal((await b.completeFromUrl(`${app}?code=CODE1`)).status, 'signedIn');
  assert.equal(server.exchanged, 'CODE1');
  assert.equal((await b.completeFromUrl(`${app}?token_hash=TH&type=magiclink`)).status, 'signedIn');
  assert.deepEqual(server.verify, { token_hash: 'TH', type: 'magiclink' });
  assert.equal(b.role, 'user', 'the profile was read after signing in');
  assert.equal((await b.completeFromUrl(app)).status, 'none');
});

test('an expired or broken link says so and points to the code', async () => {
  const b = backend(fakeServer(), { userId: null });
  const result = await b.completeFromUrl('https://club.example/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
  assert.equal(result.status, 'error');
  assert.match(result.message, /Email link is invalid or has expired.*code/);
});

test('the code request tells Supabase to come back to the app', async () => {
  const server = fakeServer();
  globalThis.location = { origin: 'https://club.example', pathname: '/volley/' };
  try {
    await backend(server, { userId: null }).sendCode('a@b.c');
  } finally {
    delete globalThis.location;
  }
  assert.deepEqual(server.otp.options, { shouldCreateUser: false, emailRedirectTo: 'https://club.example/volley/' });
});
