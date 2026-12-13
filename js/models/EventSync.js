import { EventEmitter } from '../core/EventEmitter.js';
import { toBackendError } from '../core/Backend.js';

/**
 * Keeps a match's events the same on every device, and never gets in the way of scoring.
 *
 * Streams, by the role that owns the local record:
 *   scorer   uploads its record to the OFFICIAL stream (push_official_events).
 *   coach    uploads its record to ITS OWN coach stream (push_coach_events), and pulls the official stream
 *            into the scorer record on this device (the coach screen reads it from there).
 *   spectator  pulls the PUBLIC part of the official stream through its share token.
 *
 * Offline first: the outbox is not a separate queue. It is the local record minus the events the
 * server has acknowledged (`vk.sync`), so it cannot lose an event and survives reloads. Events go
 * up in order, in batches. The server answers each event: accepted, duplicate (already there, fine)
 * or rejected. A rejected event stays in the record, is marked with the reason and is shown, never
 * dropped; so are the events of a whole call the server refused (not your match: `blocked`).
 *
 * Catch-up: the sync state keeps the last server sequence seen per stream; any device asks for
 * everything after it. Live inserts only nudge or append; a gap in the sequence triggers a catch-up.
 *
 * Known limit: Undo only changes the local record. An event the server already has stays in the
 * official log. `status().diverged` counts such events so the screen can say so.
 */
const OFFICIAL_ROLE = 'scorer'; // the local record that holds the official events
const SCORER_META = { confirmEnd: true, confirmSets: true }; // replay of the official stream needs the scorer's rules for closing sets

const keyOf = (role, matchId) => `${role}:${matchId}`;
const blank = () => ({ synced: [], lastSeq: 0, rejected: {}, blocked: null, teamId: null });

export class EventSync extends EventEmitter {
  #running = new Map(); // stream key -> promise: one operation per stream at a time
  #watchers = new Map(); // stream key -> stop()

  /**
   * @param {object} options
   * @param {JsonStore} options.store
   * @param {Backend} options.backend
   * @param {MatchLibrary} options.matches     where the records live
   * @param {number} [options.batchSize]       events per upload call (the server accepts at most 500)
   */
  constructor({ store, backend, matches, online = null, batchSize = 100, key = 'vk.sync', coachSharing = false }) {
    super();
    this.coachSharing = coachSharing; // off: only the scorer's official record is shared; a coach's scouting stays on the device
    this.online = online; // OnlineIndex: matches joined by link are labelled online
    this.store = store;
    this.backend = backend;
    this.matches = matches;
    this.batchSize = Math.min(batchSize, 500);
    this.key = key;
  }

  // ---- state ----------------------------------------------------------------
  #all() {
    return this.store.read(this.key, {});
  }

  state(role, matchId) {
    return { ...blank(), ...this.#all()[keyOf(role, matchId)] };
  }

  #update(role, matchId, change) {
    const all = this.#all();
    const next = { ...this.state(role, matchId), ...change };
    all[keyOf(role, matchId)] = next;
    this.store.write(this.key, all);
    this.emit('change', { role, matchId });
    return next;
  }

  #events(role, matchId) {
    return this.matches.readRecord(role, matchId)?.events ?? [];
  }

  /** Whether this role's own record is uploaded. Only the scorer's, unless coach sharing is switched on. */
  #shares(role) {
    return role === 'scorer' || (role === 'coach' && this.coachSharing);
  }

  /** Events this role wrote that the server has not acknowledged and has not rejected. */
  pending(role, matchId) {
    const { synced, rejected } = this.state(role, matchId);
    const done = new Set(synced);
    return this.#events(role, matchId).filter((e) => !done.has(e.id) && !(e.id in rejected));
  }

  /**
   * { pending, rejected: [{ id, type, reason }], blocked, lastSeq, diverged }
   * `blocked` is the server's message when it refused the whole upload (for example after a scorer takeover).
   */
  status(role, matchId) {
    const state = this.state(role, matchId);
    const events = this.#events(role, matchId);
    const local = new Set(events.map((e) => e.id));
    return {
      pending: this.pending(role, matchId).length,
      rejected: events.filter((e) => e.id in state.rejected).map((e) => ({ id: e.id, type: e.type, reason: state.rejected[e.id] })),
      blocked: state.blocked,
      lastSeq: state.lastSeq,
      diverged: state.synced.filter((id) => !local.has(id)).length,
    };
  }

  /** Streams on this device that have something to send or something wrong, for the home screen indicator. */
  unsynced() {
    return Object.keys(this.#all())
      .map((k) => ({ role: k.split(':')[0], matchId: k.slice(k.indexOf(':') + 1) }))
      .filter(({ role }) => this.#shares(role))
      .map((s) => ({ ...s, ...this.status(s.role, s.matchId) }))
      .filter((s) => s.pending || s.rejected.length || s.blocked);
  }

  // ---- serialise operations per stream ---------------------------------------
  #queue(role, matchId, work) {
    const key = keyOf(role, matchId);
    const run = (this.#running.get(key) ?? Promise.resolve()).catch(() => {}).then(work);
    this.#running.set(key, run);
    run.finally(() => this.#running.get(key) === run && this.#running.delete(key)).catch(() => {});
    return run;
  }

  // ---- upload ------------------------------------------------------------------
  /** Send what the server does not have yet. Resolves with a summary; never throws for a network problem. */
  flush(role, matchId) {
    return this.#queue(role, matchId, () => this.#flush(role, matchId));
  }

  async #flush(role, matchId) {
    const out = { sent: 0, accepted: 0, duplicate: 0, rejected: 0, error: null };
    if (!this.backend.canSync || !this.#shares(role)) return out;
    if (role === 'scorer' && this.backend.role !== 'scorer') return out; // only the scorer writes official events
    let teamId = null;
    if (role === 'coach') {
      try {
        teamId = await this.#coachTeam(matchId);
      } catch (error) {
        return { ...out, error: toBackendError(error) };
      }
      if (!teamId) return this.#block(role, matchId, out, 'Your team is not part of this match on the server yet. Ask an admin to assign it.');
    }
    for (;;) {
      const batch = this.pending(role, matchId).slice(0, this.batchSize);
      if (!batch.length) {
        this.#update(role, matchId, { blocked: null });
        return out;
      }
      let results;
      try {
        results = await this.backend.pushEvents(role === 'coach' ? 'coach' : 'official', { matchId, teamId, events: batch });
      } catch (error) {
        const e = toBackendError(error);
        if (e.transient) return { ...out, error: e }; // offline or signed out: events stay pending, try again later
        return this.#block(role, matchId, { ...out, error: e }, e.message); // refused as a whole: keep them, say why
      }
      const state = this.state(role, matchId);
      const synced = new Set(state.synced);
      const rejected = { ...state.rejected };
      let lastSeq = state.lastSeq;
      const answered = new Set();
      for (const r of results) {
        answered.add(r.id);
        out.sent += 1;
        if (r.outcome === 'rejected') {
          rejected[r.id] = r.reason ?? 'rejected';
          out.rejected += 1;
        } else {
          synced.add(r.id);
          out[r.outcome === 'duplicate' ? 'duplicate' : 'accepted'] += 1;
          if (role === 'scorer' && r.seq) lastSeq = Math.max(lastSeq, r.seq); // our own events are in the stream too
        }
      }
      // An event the server did not answer for stays pending; stop if nothing moved, so a bad reply cannot loop.
      if (!batch.some((e) => answered.has(e.id))) return { ...out, error: toBackendError(new Error('The server did not answer for these events.')) };
      const uploaded = state.uploaded || (role === 'scorer' && (out.accepted > 0 || out.duplicate > 0)); // this device wrote this match's official record
      this.#update(role, matchId, { synced: [...synced], rejected, lastSeq, blocked: null, uploaded });
    }
  }

  #block(role, matchId, out, message) {
    this.#update(role, matchId, { blocked: message });
    return { ...out, error: out.error ?? toBackendError(new Error(message)) };
  }

  /** The server team id this coach writes for in this match (cached after the first lookup). */
  async #coachTeam(matchId) {
    const cached = this.state('coach', matchId).teamId;
    if (cached) return cached;
    const teams = await this.backend.matchTeams(matchId);
    const mine = new Set(this.backend.profile?.teams ?? []);
    const teamId = [teams?.home, teams?.away].find((t) => t && mine.has(t)) ?? null;
    if (teamId) this.#update('coach', matchId, { teamId, teamName: this.backend.profile?.teamNames?.[teamId] ?? null });
    return teamId;
  }

  /** The name of the team this coach is assigned to in a match (known once the match has been opened online), or null. */
  coachTeamName(matchId) {
    return this.state('coach', matchId).teamName ?? null;
  }

  /** Drop everything this device keeps about a match's sync (after the match was removed from the device). */
  forget(matchId) {
    const all = this.#all();
    for (const role of ['scorer', 'coach', 'spectator']) delete all[keyOf(role, matchId)];
    this.store.write(this.key, all);
    const follows = this.store.read('vk.follows', {});
    if (matchId in follows) {
      delete follows[matchId];
      this.store.write('vk.follows', follows);
    }
    this.emit('change', { role: 'scorer', matchId });
  }

  /** Give rejected events another try (after an admin fixed the cause). */
  retryRejected(role, matchId) {
    this.#update(role, matchId, { rejected: {}, blocked: null });
    return this.flush(role, matchId);
  }

  /** Flush every stream on this device that has pending events. */
  async flushAll() {
    const streams = Object.keys(this.#all())
      .map((k) => ({ role: k.split(':')[0], matchId: k.slice(k.indexOf(':') + 1) }))
      .filter(({ role }) => this.#shares(role));
    const seen = new Set(streams.map((s) => keyOf(s.role, s.matchId)));
    // Records that never synced have no state yet: include the roles this device writes as.
    const role = this.backend.role;
    if (this.#shares(role)) {
      for (const info of this.matches.infos()) if (!seen.has(keyOf(role, info.id)) && this.#events(role, info.id).length) streams.push({ role, matchId: info.id });
    }
    const results = [];
    for (const s of streams) if (this.pending(s.role, s.matchId).length) results.push({ ...s, ...(await this.flush(s.role, s.matchId)) });
    return results;
  }

  /** Call after a local write: sends the new events soon, without ever blocking the caller. */
  push(role, matchId) {
    if (!this.backend.canSync) return;
    this.flush(role, matchId).catch(() => {});
  }

  // ---- download --------------------------------------------------------------------
  /**
   * Fetch what this device has not seen. `role` 'scorer' and 'coach' read the official stream into the scorer record;
   * 'coach-own' restores the coach's own stream into the coach record on a new device.
   */
  catchUp(role, matchId) {
    return this.#queue(role === 'coach-own' ? 'coach' : OFFICIAL_ROLE, matchId, () => this.#catchUp(role, matchId));
  }

  async #catchUp(role, matchId) {
    const own = role === 'coach-own';
    if (own && !this.coachSharing) return { added: 0 }; // nothing of a coach is stored online
    const streamRole = own ? 'coach' : OFFICIAL_ROLE;
    let added = 0;
    for (;;) {
      const state = this.state(streamRole, matchId);
      const after = own ? state.coachSeq ?? 0 : state.lastSeq;
      const teamId = own ? await this.#coachTeam(matchId) : null;
      const rows = await this.backend.fetchEvents(own ? 'coach' : 'official', { matchId, teamId, after });
      if (!rows.length) break;
      added += this.#merge(streamRole, matchId, rows, own ? 'coachSeq' : 'lastSeq');
      if (rows.length < 1000) break;
    }
    return { added };
  }

  /**
   * Append rows (oldest first) that the record does not hold yet, mark them as synced so they are never re-sent,
   * and move the sequence forward. Returns how many events were added.
   */
  #merge(role, matchId, rows, seqField = 'lastSeq') {
    const record = this.matches.readRecord(role, matchId);
    const events = [...(record?.events ?? [])];
    const have = new Set(events.map((e) => e.id));
    const state = this.state(role, matchId);
    const synced = new Set(state.synced);
    let added = 0;
    for (const { event } of rows) {
      synced.add(event.id);
      if (have.has(event.id)) continue;
      events.push(event);
      have.add(event.id);
      added += 1;
    }
    const moved = seqField ? { [seqField]: Math.max(state[seqField] ?? 0, ...rows.map((r) => r.seq)) } : {};
    this.#update(role, matchId, { synced: [...synced], ...moved });
    if (added) {
      // Replay of the official stream needs the scorer's close-the-set rules, which live in the record meta.
      const meta = role === OFFICIAL_ROLE ? { ...SCORER_META, ...(record?.meta ?? {}) } : { ...(record?.meta ?? {}) };
      this.matches.writeRecord(role, matchId, { events, meta });
      this.matches.emit('change', { role, id: matchId, external: true, remote: true }); // an open screen reloads
    }
    return added;
  }

  // ---- live ---------------------------------------------------------------------------
  /**
   * Follow the official stream of a match as a signed-in coach, scorer (takeover) or admin. Catches up now and on every
   * reconnect. Returns a stop function.
   */
  async watch(matchId) {
    const key = `official:${matchId}`;
    this.#watchers.get(key)?.();
    const sync = () => this.catchUp(OFFICIAL_ROLE, matchId).catch((error) => this.emit('error', toBackendError(error)));
    const stop = await this.backend.subscribe(
      'official',
      { matchId },
      {
        onRow: (row) => {
          const { lastSeq } = this.state(OFFICIAL_ROLE, matchId);
          if (row.seq <= lastSeq) return; // already have it
          if (row.seq === lastSeq + 1) this.#queue(OFFICIAL_ROLE, matchId, async () => this.#merge(OFFICIAL_ROLE, matchId, [row])); // contiguous: take it as is
          else sync(); // a gap: ask for the missing ones
        },
        onStatus: (status) => status === 'SUBSCRIBED' && sync(),
      },
    );
    const stopAll = () => {
      stop();
      this.#watchers.delete(key);
    };
    this.#watchers.set(key, stopAll);
    return stopAll;
  }

  /**
   * Join a match through a spectator token (a link or QR code): stores the public info so the match opens in the
   * spectator list, fetches the public events and keeps following them. Returns { matchId, stop }.
   */
  async follow(token) {
    const shared = await this.backend.spectatorMatch(token);
    if (!shared) throw toBackendError(Object.assign(new Error('This link is not valid any more. Ask the scorer for a new one.'), { code: '22023' }));
    const { matchId } = shared;
    this.#storeInfo(matchId, shared.publicInfo);
    this.online?.mark('match', matchId, 'spectator');
    this.store.write('vk.follows', { ...this.store.read('vk.follows', {}), [matchId]: token }); // so the match can be followed again when it is opened
    const streamRole = 'spectator';
    const pull = () =>
      this.#queue(OFFICIAL_ROLE, matchId, async () => {
        for (;;) {
          const after = this.state(streamRole, matchId).lastSeq;
          const rows = await this.backend.spectatorEvents(token, { after });
          if (!rows.length) return;
          this.#merge(OFFICIAL_ROLE, matchId, rows, null); // the spectator reads the scorer record; only the spectator stream remembers where it is
          this.#update(streamRole, matchId, { lastSeq: Math.max(...rows.map((r) => r.seq)) });
          if (rows.length < 500) return;
        }
      });
    await pull();
    let stopLive = () => {};
    try {
      // Public events have gaps in the sequence (private ones are hidden), so a broadcast is only a nudge: ask for what is new.
      stopLive = await this.backend.subscribeSpectator(token, {
        onNudge: () => pull().catch((error) => this.emit('error', toBackendError(error))),
        onStatus: (status) => status === 'SUBSCRIBED' && pull().catch(() => {}),
      });
    } catch (error) {
      this.emit('error', toBackendError(error)); // no live link (offline): the fetched events are still there
    }
    return { matchId, status: shared.status, stop: () => stopLive() };
  }

  #storeInfo(matchId, info) {
    if (!info || typeof info !== 'object' || !info.home || !info.away) return;
    const local = this.matches.info(matchId);
    this.matches.writeInfo({ ...(local ?? {}), ...info, id: matchId }); // the public part replaces the shared info on this device
  }

  /**
   * Scorer: publish what spectators may see of a match (teams with names and numbers, rules, details).
   * Rosters can include minors: this is the one place the scorer decides what leaves the device.
   */
  async publishInfo(matchId) {
    const info = this.matches.info(matchId);
    if (!info) throw new Error('Unknown match');
    const { id, config, home, away, details, createdAt, tournamentId, fixtureId } = info;
    // Spectators get shirt numbers only: player names are removed before anything leaves the device.
    const numbersOnly = (team) => ({ ...team, players: (team.players ?? []).map(({ name, ...player }) => ({ ...player, name: '' })) });
    await this.backend.publishInfo(matchId, { id, config, home: numbersOnly(home), away: numbersOnly(away), details, createdAt, tournamentId, fixtureId });
  }


  /**
   * A screen opened a match: do what this role needs to stay current. Returns a stop function for the screen to call.
   *   coach      restore its own stream, then follow the official stream live
   *   scorer     catch up once (a takeover starts from the stream) and send anything pending
   *   spectator  follow again through the token it joined with
   * Never throws and never waits: a failure is emitted as `error` and the screen works from what is on the device.
   */
  open(role, matchId) {
    let stopped = false;
    let stop = () => {};
    const keep = (fn) => (stopped ? fn() : (stop = fn));
    (async () => {
      try {
        if (role === 'spectator') {
          const token = this.store.read('vk.follows', {})[matchId];
          if (token) keep((await this.follow(token)).stop);
        } else if (this.backend.canSync && role === 'coach') {
          await this.catchUp('coach-own', matchId).catch(() => {}); // only does something when coach sharing is on
          await this.#coachTeam(matchId).catch(() => {}); // which team this coach is assigned to (for linking their own team)
          keep(await this.watch(matchId)); // the coach reads the official record live
        } else if (this.backend.canSync && role === 'scorer') {
          await this.catchUp('scorer', matchId);
          await this.flush('scorer', matchId);
        }
      } catch (error) {
        this.emit('error', toBackendError(error));
      }
    })();
    return () => {
      stopped = true;
      stop();
    };
  }

  /** Scorer: publish the public info and make a spectator link. Returns the token (the app builds the URL). */
  async share(matchId) {
    await this.publishInfo(matchId);
    return this.backend.createShare(matchId);
  }

  /** Stop everything this object started. */
  stopAll() {
    for (const stop of [...this.#watchers.values()]) stop();
    this.#watchers.clear();
  }
}
