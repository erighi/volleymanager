/**
 * The connection to the Supabase backend (Postgres + Auth + Realtime), see BACKEND_HANDOVER.md.
 *
 * What lives here: configuration (project URL and the PUBLIC anon key, `vk.backend`), sign-in,
 * the signed-in profile (role, teams) cached for offline use, and thin wrappers around the
 * database functions of migrations/0001_init.sql. It decides nothing about access: Row-Level
 * Security and the push_* functions do. It never holds a service key.
 *
 * Two shapes:
 *   - the event/auth API used by EventSync (pushEvents, fetchEvents, subscribe..., spectator...)
 *   - the Drive shape (`list`, `read`, `upload`, `update`) so ScheduleSync works on it unchanged
 *
 * The Supabase client is injected (`clientFactory`) so everything is testable offline. In the
 * browser the default factory uses the vendored UMD bundle (vendor/supabase-js-*.umd.js, in the
 * service worker's cache, so it also loads with no connection).
 */
import { uid } from './uid.js';

export const SUPABASE_BUNDLE = new URL('../../vendor/supabase-js-2.119.0.umd.js', import.meta.url).href;
export const SCHEDULE_FORMAT = 'volley-keeper-schedule';
const TOURNAMENT = 'schedule-tournament-';
const MATCH = 'schedule-match-';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * kind says what to do about it:
 *   offline  no connection or server unreachable: keep the data, try again later
 *   auth     not signed in, or the session expired: sign in, then try again
 *   denied   the server refused (role, assignment, match not yours): retrying will not help
 *   invalid  the request itself was wrong (bad batch, too large)
 */
export class BackendError extends Error {
  constructor(message, { kind = 'offline', code = '', status = 0 } = {}) {
    super(message);
    this.name = 'BackendError';
    this.kind = kind;
    this.code = code;
    this.status = status;
  }
  get transient() {
    return this.kind === 'offline' || this.kind === 'auth';
  }
}

/** Turn whatever the client threw or returned into a BackendError. */
export function toBackendError(error) {
  if (error instanceof BackendError) return error;
  const message = String(error?.message ?? error ?? 'Unknown error');
  const code = String(error?.code ?? '');
  const status = Number(error?.status ?? 0);
  if (code === '28000' || code === 'PGRST301' || status === 401 || /jwt|not authenticated/i.test(message)) return new BackendError(message, { kind: 'auth', code, status });
  if (code === '42501' || status === 403) return new BackendError(message, { kind: 'denied', code, status });
  if (['22023', '54000', '23514', '22P02', 'P0002'].includes(code) || (status >= 400 && status < 500 && status !== 408 && status !== 429)) return new BackendError(message, { kind: 'invalid', code, status });
  return new BackendError(message, { kind: 'offline', code, status }); // fetch failures, timeouts, 5xx, no code at all
}

/** Loads the vendored bundle once and returns Supabase's createClient. */
let bundle = null;
function loadBundle() {
  if (globalThis.supabase?.createClient) return Promise.resolve(globalThis.supabase);
  bundle ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SUPABASE_BUNDLE;
    script.async = true;
    script.onload = () => (globalThis.supabase?.createClient ? resolve(globalThis.supabase) : reject(new Error('Supabase library did not load')));
    script.onerror = () => {
      bundle = null; // let the next attempt retry
      reject(new BackendError('Could not load the sync library. Open the app once online so it can be saved.', { kind: 'offline' }));
    };
    document.head.append(script);
  });
  return bundle;
}

/** Default client: PKCE flow and no URL detection, because the hash router owns the URL. */
export async function supabaseFactory({ url, anonKey }) {
  const { createClient } = await loadBundle();
  return createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce', storageKey: 'vk.backend.auth' },
    realtime: { params: { eventsPerSecond: 20 } },
  });
}

const slug = (value) => String(value ?? '').trim();

export class Backend {
  #client = null;
  #clientPromise = null;
  #profile = null;

  /**
   * @param {object} options
   * @param {JsonStore} options.store            remembers `vk.backend` (url, anonKey, deviceId, cached profile)
   * @param {Function}  [options.clientFactory]  ({ url, anonKey }) => Promise<SupabaseClient>
   */
  constructor({ store, clientFactory = supabaseFactory, key = 'vk.backend' }) {
    this.store = store;
    this.clientFactory = clientFactory;
    this.key = key;
    const settings = this.#read();
    if (!settings.deviceId) this.#save({ deviceId: `d-${uid().slice(0, 8)}` });
    this.#profile = settings.profile ?? null;
  }

  // ---- settings -----------------------------------------------------------
  #read() {
    return { url: '', anonKey: '', deviceId: '', profile: null, ...this.store.read(this.key, {}) };
  }

  #save(changes) {
    this.store.write(this.key, { ...this.#read(), ...changes });
  }

  get url() {
    return this.#read().url;
  }
  get anonKey() {
    return this.#read().anonKey;
  }
  /** Stable per device; stored with every event so the audit shows which phone wrote it. */
  get deviceId() {
    return this.#read().deviceId;
  }
  get isConfigured() {
    return Boolean(this.url && this.anonKey);
  }

  /** The URL and the PUBLIC anon key. A service_role key is refused: it must never reach a device. */
  configure({ url, anonKey }) {
    const nextUrl = slug(url).replace(/\/+$/, '');
    const nextKey = slug(anonKey);
    if (nextUrl && !/^https:\/\/[^/\s]+$/.test(nextUrl)) throw new BackendError('The project URL looks like https://abcd.supabase.co', { kind: 'invalid' });
    if (nextKey && BackendKey.isServiceRole(nextKey)) throw new BackendError('That is a service_role key. Use the anon (public) key; the service key must never be in the app.', { kind: 'invalid' });
    if (nextUrl !== this.url || nextKey !== this.anonKey) {
      this.#client = null;
      this.#clientPromise = null;
      this.#profile = null;
      this.#save({ url: nextUrl, anonKey: nextKey, profile: null });
    }
  }

  async client() {
    if (!this.isConfigured) throw new BackendError('Enter the project URL and the anon key first.', { kind: 'invalid' });
    if (this.#client) return this.#client;
    this.#clientPromise ??= Promise.resolve(this.clientFactory({ url: this.url, anonKey: this.anonKey })).then(
      (client) => (this.#client = client),
      (error) => {
        this.#clientPromise = null;
        throw toBackendError(error);
      },
    );
    return this.#clientPromise;
  }

  /** Run a client call and unwrap { data, error }. Every failure becomes a BackendError. */
  async #run(work) {
    const client = await this.client();
    let result;
    try {
      result = await work(client);
    } catch (error) {
      throw toBackendError(error);
    }
    if (result?.error) throw toBackendError(result.error);
    return result?.data ?? null;
  }

  // ---- authentication -----------------------------------------------------
  /** Password sign-in. */
  async signInWithPassword(email, password) {
    await this.#run((c) => c.auth.signInWithPassword({ email: slug(email), password }));
    return this.refreshProfile();
  }

  /**
   * Email code sign-in (no password). Sends a 6 digit code, type it in the app with verifyCode().
   * A code, not a link, because an installed PWA and the browser that opens a mail link do not share
   * storage. Only invited users can sign in (`shouldCreateUser: false`): an admin creates the account.
   */
  async sendCode(email) {
    // emailRedirectTo: where the link in the email (if the template has one) comes back to, the app itself; it must also be
    // in the project's Redirect URLs, otherwise Supabase uses the Site URL instead.
    const emailRedirectTo = `${globalThis.location?.origin ?? ''}${globalThis.location?.pathname ?? '/'}`;
    await this.#run((c) => c.auth.signInWithOtp({ email: slug(email), options: { shouldCreateUser: false, emailRedirectTo } }));
  }

  async verifyCode(email, code) {
    await this.#run((c) => c.auth.verifyOtp({ email: slug(email), token: slug(code), type: 'email' }));
    return this.refreshProfile();
  }

  /**
   * Finish a sign-in that came back as a link (the link in a Supabase email lands on the app with tokens in the address).
   * Handles the three shapes Supabase uses: #access_token=...&refresh_token=... (invite, confirm, implicit magic link),
   * ?code=... (PKCE magic link, only in the browser that asked for it) and ?token_hash=...&type=... (custom template).
   * Returns { status: 'signedIn' | 'error', message }.
   */
  async completeFromUrl(href) {
    const { hash, query } = parseAuthLink(href);
    const failed = hash.get('error_description') ?? query.get('error_description') ?? hash.get('error') ?? query.get('error');
    if (failed) return { status: 'error', message: `${failed.replaceAll('+', ' ')}. Request a new code and type it in the app instead.` };
    try {
      if (hash.get('access_token') && hash.get('refresh_token')) {
        await this.#run((c) => c.auth.setSession({ access_token: hash.get('access_token'), refresh_token: hash.get('refresh_token') }));
      } else if (query.get('code')) {
        await this.#run((c) => c.auth.exchangeCodeForSession(query.get('code')));
      } else if (query.get('token_hash')) {
        await this.#run((c) => c.auth.verifyOtp({ token_hash: query.get('token_hash'), type: query.get('type') || 'email' }));
      } else {
        return { status: 'none', message: '' };
      }
      await this.refreshProfile();
      return { status: 'signedIn', message: '' };
    } catch (error) {
      const e = toBackendError(error);
      const sameBrowser = query.get('code') ? ' A link only works in the browser that asked for it: type the code from the email in the app instead.' : '';
      return { status: 'error', message: `${e.message}.${sameBrowser}` };
    }
  }

  async signInWithGoogle() {
    await this.#run((c) => c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${globalThis.location?.origin ?? ''}${globalThis.location?.pathname ?? '/'}` } }));
  }

  async signOut() {
    this.logClientEvent('sign_out').catch(() => {});
    try {
      await (await this.client()).auth.signOut();
    } catch {
      /* signing out while offline: the local session is dropped on the next start */
    }
    this.#profile = null;
    this.#save({ profile: null });
  }

  /** The Supabase session, or null (also null when offline and nothing is stored). */
  async session() {
    if (!this.isConfigured) return null;
    try {
      const { data } = await (await this.client()).auth.getSession();
      return data?.session ?? null;
    } catch {
      return null;
    }
  }

  async userId() {
    return (await this.session())?.user?.id ?? null;
  }

  /** Call `handler(session|null)` when the user signs in or out. Returns an unsubscribe function. */
  async onAuthChange(handler) {
    const { data } = (await this.client()).auth.onAuthStateChange((_event, session) => handler(session ?? null));
    return () => data?.subscription?.unsubscribe?.();
  }

  /** Cached profile: { userId, role, teamId, displayName, teams[] }. Works offline, so the role routing does too. */
  get profile() {
    return this.#profile;
  }
  get role() {
    return this.#profile?.role ?? null;
  }

  /** Read the profile and the coach's team assignments from the server and cache them. */
  async refreshProfile() {
    const session = await this.session();
    if (!session) {
      this.#profile = null;
      this.#save({ profile: null });
      return null;
    }
    const userId = session.user.id;
    const row = await this.#run((c) => c.from('profiles').select('role, team_id, display_name').eq('user_id', userId).maybeSingle());
    if (!row) {
      this.#profile = null;
      this.#save({ profile: null });
      throw new BackendError('You are signed in, but an admin has not given you a role yet.', { kind: 'denied' });
    }
    const assigned = await this.#run((c) => c.from('coach_assignments').select('team_id').eq('user_id', userId));
    // The club or association registered on an organizer account (organizers table, migration 0002); absent before it.
    const organizer = await this.#run((c) => c.from('organizers').select('club_name, club_authority_confirmed_at').eq('user_id', userId).maybeSingle()).catch(() => null);
    const mine = (assigned ?? []).map((a) => a.team_id);
    const named = mine.length ? (await this.#run((c) => c.from('teams').select('id, name')).catch(() => [])) ?? [] : [];
    const teamNames = Object.fromEntries(named.filter((t) => mine.includes(t.id)).map((t) => [t.id, t.name]));
    const club = organizer?.club_name && organizer.club_authority_confirmed_at ? organizer.club_name : null;
    this.#profile = { userId, role: row.role, teamId: row.team_id ?? null, displayName: row.display_name ?? '', teams: mine, teamNames, club };
    this.#save({ profile: this.#profile });
    this.logClientEvent('sign_in', { device: this.deviceId }).catch(() => {});
    return this.#profile;
  }

  /** Signed in with a usable session (profile cached counts: the token refreshes when the network is back). */
  get canSync() {
    return this.isConfigured && Boolean(this.#profile);
  }

  // ---- official stream and coach stream -----------------------------------
  /**
   * Upload events in order. Returns one result per event: { id, outcome: 'accepted'|'duplicate'|'rejected', seq, reason }.
   * Throws BackendError for a whole-call problem (offline, signed out, not your match).
   */
  async pushEvents(kind, { matchId, teamId = null, events }) {
    const rows = await this.#run((c) =>
      kind === 'coach'
        ? c.rpc('push_coach_events', { p_match: matchId, p_team: teamId, p_device: this.deviceId, p_events: events })
        : c.rpc('push_official_events', { p_match: matchId, p_device: this.deviceId, p_events: events }),
    );
    return (rows ?? []).map((r) => ({ id: r.ev_id, outcome: r.outcome, seq: r.ev_seq ?? null, reason: r.reason ?? null }));
  }

  /** Events with a server sequence above `after`, oldest first: [{ seq, event }] with event = { id, type, t, ...payload }. */
  async fetchEvents(kind, { matchId, teamId = null, after = 0, limit = 1000 }) {
    const rows = await this.#run((c) => {
      let query = c
        .from(kind === 'coach' ? 'coach_events' : 'official_events')
        .select('seq, event_id, type, t, payload')
        .eq('match_id', matchId)
        .gt('seq', after)
        .order('seq', { ascending: true })
        .limit(limit);
      if (kind === 'coach') query = query.eq('team_id', teamId);
      return query;
    });
    return (rows ?? []).map(rowToEvent);
  }

  /**
   * Live inserts of one match's stream. `onRow({ seq, event })` per row, `onStatus('SUBSCRIBED'|...)` on every
   * connection change (the caller catches up on SUBSCRIBED, which also covers reconnects). Returns a stop function.
   */
  async subscribe(kind, { matchId, teamId = null }, { onRow, onStatus = () => {} }) {
    const client = await this.client();
    const table = kind === 'coach' ? 'coach_events' : 'official_events';
    const filter = `match_id=eq.${matchId}`;
    const channel = client
      .channel(`${kind}:${matchId}:${teamId ?? ''}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table, filter }, ({ new: row }) => {
        if (kind === 'coach' && row.team_id !== teamId) return;
        onRow(rowToEvent(row));
      })
      .subscribe((status) => onStatus(status));
    return () => client.removeChannel(channel);
  }

  // ---- spectators (no account, token only) ----------------------------------
  async spectatorMatch(token) {
    const rows = await this.#run((c) => c.rpc('spectator_match', { p_token: slug(token) }));
    const row = rows?.[0];
    return row ? { matchId: row.match_id, status: row.status, publicInfo: row.public_info ?? {} } : null;
  }

  async spectatorEvents(token, { after = 0, limit = 500 } = {}) {
    const rows = await this.#run((c) => c.rpc('spectator_events', { p_token: slug(token), p_after: after, p_limit: limit }));
    return (rows ?? []).map(rowToEvent);
  }

  /** Nudges for a shared match. `onNudge()` fires on any new public event; the caller then asks spectatorEvents(). */
  async subscribeSpectator(token, { onNudge, onStatus = () => {} }) {
    const client = await this.client();
    const channel = client
      .channel(`spectator:${slug(token)}`)
      .on('broadcast', { event: 'event' }, () => onNudge())
      .subscribe((status) => onStatus(status));
    return () => client.removeChannel(channel);
  }

  // ---- match administration -------------------------------------------------
  /** Which teams play a match (server team ids), to find the coach's own team. */
  async matchTeams(matchId) {
    const row = await this.#run((c) => c.from('matches').select('home_team_id, away_team_id, scorer_id, status').eq('id', matchId).maybeSingle());
    return row ? { home: row.home_team_id, away: row.away_team_id, scorerId: row.scorer_id, status: row.status } : null;
  }

  /** The info of matches by id (only those the caller may read): for looking at a match without keeping it on the device. */
  async matchInfos(ids) {
    return (await this.#run((c) => c.from('matches').select('id, info').in('id', ids))) ?? [];
  }

  /** What spectators may see of a match. The scorer decides what goes in (names and numbers as published). */
  async publishInfo(matchId, publicInfo) {
    await this.#run((c) => c.from('matches').update({ public_info: publicInfo }).eq('id', matchId));
  }

  /** A new spectator link token for a match (scorer of that match, or admin). */
  async createShare(matchId, expiresAt = null) {
    return this.#run((c) => c.rpc('create_share', { p_match: matchId, p_expires: expiresAt }));
  }

  async revokeShare(token) {
    await this.#run((c) => c.rpc('revoke_share', { p_token: token }));
  }

  /** The tokens of a match the caller may see. */
  async shares(matchId) {
    return (await this.#run((c) => c.from('match_shares').select('token, created_at, expires_at, revoked_at').eq('match_id', matchId).order('created_at', { ascending: false }))) ?? [];
  }

  /** Only export and restore are worth reporting from the client; sign in/out are logged by the app. Never blocks anything. */
  async logClientEvent(action, detail = {}) {
    if (!this.canSync) return;
    await this.#run((c) => c.rpc('log_client_event', { p_action: action, p_detail: detail }));
  }

  // ---- admin ----------------------------------------------------------------
  // Plain table calls: RLS lets only an admin through, so a non-admin gets a 'denied' error.
  admin = {
    profiles: () => this.#run((c) => c.from('profiles').select('*').order('created_at')),
    setProfile: ({ userId, role, teamId = null, displayName = '' }) => this.#run((c) => c.from('profiles').upsert({ user_id: userId, role, team_id: teamId, display_name: displayName })),
    teams: () => this.#run((c) => c.from('teams').select('*').order('name')),
    addTeam: (name) => this.#run((c) => c.from('teams').insert({ name }).select().single()),
    assignCoach: (userId, teamId) => this.#run((c) => c.from('coach_assignments').insert({ user_id: userId, team_id: teamId })),
    unassignCoach: (userId, teamId) => this.#run((c) => c.from('coach_assignments').delete().eq('user_id', userId).eq('team_id', teamId)),
    assignScorer: (matchId, scorerId) => this.#run((c) => c.rpc('assign_scorer', { p_match: matchId, p_scorer: scorerId })),
    setMatchTeams: (matchId, homeTeamId, awayTeamId) => this.#run((c) => c.from('matches').update({ home_team_id: homeTeamId, away_team_id: awayTeamId }).eq('id', matchId)),
    deleteUser: (userId) => this.#run((c) => c.rpc('admin_delete_user', { p_user: userId })),
    deleteTeam: (teamId) => this.#run((c) => c.rpc('admin_delete_team', { p_team: teamId })),
    audit: (limit = 200) => this.#run((c) => c.from('audit_log').select('*').order('id', { ascending: false }).limit(limit)),
  };

  // ---- Drive shape: lets ScheduleSync run on the backend unchanged ----------
  /** A coach cannot write schedule data (RLS); ScheduleSync then only pulls. */
  get readOnly() {
    return this.role !== 'scorer' && this.role !== 'admin';
  }

  /** [{ id, name, createdTime }]: one entry per tournament and per match the caller can see. */
  async list() {
    const [tournaments, matches] = await Promise.all([
      this.#run((c) => c.from('tournaments').select('id, updated_at')),
      this.#run((c) => c.from('matches').select('id, updated_at').neq('status', 'cancelled')),
    ]);
    return [
      ...(tournaments ?? []).map((r) => ({ id: `${TOURNAMENT}${r.id}.json`, name: `${TOURNAMENT}${r.id}.json`, createdTime: r.updated_at })),
      ...(matches ?? []).map((r) => ({ id: `${MATCH}${r.id}.json`, name: `${MATCH}${r.id}.json`, createdTime: r.updated_at })),
    ];
  }

  /** The schedule document of one entry, in the format ScheduleSync writes. */
  async read(fileId) {
    const { kind, id } = parseName(fileId);
    if (kind === 'tournament') {
      const row = await this.#run((c) => c.from('tournaments').select('data, owner, club').eq('id', id).maybeSingle());
      if (!row) throw new BackendError('That tournament is not on the server.', { kind: 'invalid', status: 404 });
      return { format: SCHEDULE_FORMAT, kind, item: row.data, origin: await this.#origin(row) };
    }
    const row = await this.#run((c) => c.from('matches').select('info, owner, club').eq('id', id).maybeSingle());
    if (!row) throw new BackendError('That match is not on the server.', { kind: 'invalid', status: 404 });
    return { format: SCHEDULE_FORMAT, kind, item: row.info, origin: await this.#origin(row) };
  }

  /** Where a row comes from: yours (and under which club, if any) or someone else's. Used to keep personal, club and assigned items apart. */
  async #origin(row) {
    const me = this.#profile?.userId ?? (await this.userId());
    return { mine: Boolean(me) && row.owner === me, club: row.club ?? null };
  }

  /** Create the row for a schedule document. Returns { id, name }. */
  async upload(name, doc) {
    const { kind, id } = parseName(name);
    const userId = await this.userId();
    if (!userId) throw new BackendError('Sign in first.', { kind: 'auth' });
    const updatedAt = new Date(doc.item?.updatedAt ?? Date.now()).toISOString();
    const club = doc.club ?? null; // null: personal; a name: published under that club (the server checks it is yours)
    if (kind === 'tournament') await this.#run((c) => c.from('tournaments').insert({ id, owner: userId, club, data: doc.item, updated_at: updatedAt }));
    else await this.#run((c) => c.from('matches').insert({ id, owner: userId, club, info: doc.item, scorer_id: this.role === 'scorer' ? userId : null, status: 'scheduled', updated_at: updatedAt }));
    return { id: name, name };
  }

  /** Replace the content of an existing row. The server keeps the newer copy and never overwrites a started match. */
  async update(fileId, doc) {
    const { kind, id } = parseName(fileId);
    const updatedAt = new Date(doc.item?.updatedAt ?? Date.now()).toISOString();
    if (kind === 'tournament') await this.#run((c) => c.from('tournaments').update({ data: doc.item, updated_at: updatedAt }).eq('id', id));
    else await this.#run((c) => c.from('matches').update({ info: doc.item, updated_at: updatedAt }).eq('id', id));
    return { id: fileId, name: fileId };
  }
}

/** Whether an address is a sign-in link coming back from Supabase (and not one of the app's own #/routes). */
export function isAuthLink(href) {
  try {
    const { hash, query } = parseAuthLink(href);
    return ['access_token', 'error_description', 'error'].some((k) => hash.has(k)) || ['code', 'token_hash', 'error_description', 'error'].some((k) => query.has(k));
  } catch {
    return false;
  }
}

function parseAuthLink(href) {
  const url = new URL(href);
  return { hash: new URLSearchParams(url.hash.startsWith('#/') ? '' : url.hash.replace(/^#/, '')), query: url.searchParams };
}

/** True for the Supabase service_role JWT (role claim) or the new secret key format. */
export const BackendKey = {
  isServiceRole(key) {
    if (/^sb_secret_/.test(key)) return true;
    try {
      const payload = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      return payload?.role === 'service_role';
    } catch {
      return false;
    }
  },
};

function parseName(name) {
  const text = String(name);
  const kind = text.startsWith(TOURNAMENT) ? 'tournament' : text.startsWith(MATCH) ? 'match' : null;
  const id = kind ? text.slice((kind === 'tournament' ? TOURNAMENT : MATCH).length).replace(/\.json$/, '') : '';
  if (!kind || !UUID.test(id)) throw new BackendError(`Not a schedule entry: ${text}`, { kind: 'invalid' });
  return { kind, id };
}

/** A table row or an RPC row -> { seq, event } with event = { id, type, t, ...payload } as the app stores it. */
export function rowToEvent(row) {
  return { seq: Number(row.seq), event: { ...(row.payload ?? {}), id: row.event_id, type: row.type, t: Number(row.t) } };
}
