/**
 * Keeps the schedule (tournaments and matches not yet started) the same on every device through
 * one Google Drive folder, so a plan made on one device shows up on the others.
 *
 * What travels: the PLAN, one small file per item in the Drive folder:
 *   schedule-tournament-<id>.json   teams, rules, fixtures with date and court
 *   schedule-match-<id>.json        a match that is scheduled but not started
 * What does not: scores and event records. They stay on the device that scored the match (use
 * the JSON backup for those). A match that has started is never overwritten by the schedule.
 *
 * Conflicts: the copy with the later `updatedAt` wins, item by item. Fixtures keep the match
 * this device started for them. Deleting an item is not synced (it would come back at the next sync).
 */
const TOURNAMENT = 'schedule-tournament-';
const MATCH = 'schedule-match-';
const FORMAT = 'volley-keeper-schedule';
/** When an item last changed; items saved before stamps existed count from their creation. */
const stamp = (item) => item.updatedAt ?? item.createdAt ?? 0;

export class ScheduleSync {
  /**
   * @param {object} options
   * @param {JsonStore} options.store
   * @param {GoogleDrive} options.drive
   * @param {string[]} options.roles   the roles whose records tell whether a match has started
   * @param {EventEmitter[]} [options.notify]  repositories to emit `change` on after a pull
   */
  constructor({ store, drive, integrity = null, roles = ['scorer', 'coach'], notify = [], now = () => Date.now(), key = 'vk.drive.lastSync', onItem = null, canPush = () => true, clubOf = () => null, skipPull = () => false }) {
    this.skipPull = skipPull; // (kind, id) => true for items that must not come back to this device (removed after the match, see Retention)
    this.clubOf = clubOf; // (kind, id) => the club an item is published under, or null for personal
    this.canPush = canPush; // (kind, id) => boolean: only items that may leave the device are sent (online sync: the ones the user published)
    this.onItem = onItem; // (kind, id, as) for every item that exists on the remote side: the app uses it to label items as online
    this.key = key;
    this.store = store;
    this.drive = drive;
    this.integrity = integrity; // checks and signs the files (see Integrity)
    this.roles = roles;
    this.notify = notify;
    this.now = now;
  }

  get lastSync() {
    return this.store.read(this.key, null);
  }

  #hasStarted(id) {
    return this.roles.some((role) => (this.store.read(`vk.records.${role}`, {})[id]?.events?.length ?? 0) > 0);
  }

  /** Matches that belong in the schedule: not part of a tournament or court QR, and not started. */
  #scheduledMatches() {
    return this.store.read('vk.matches', []).filter((m) => !m.tournamentId && !m.fixtureId && !this.#hasStarted(m.id));
  }

  /** Pull then push. Returns what changed on each side. */
  async sync() {
    const remote = await this.#readRemote();
    const pulled = this.#pull(remote);
    const pushed = this.drive.readOnly ? { tournaments: 0, matches: 0 } : await this.#push(remote); // a role that cannot write the schedule (a coach on the backend) only pulls
    const rejected = [...remote.values()].filter((r) => r.rejected).map((r) => r.name); // files that failed the integrity check
    this.store.write(this.key, new Date(this.now()).toISOString());
    this.notify.forEach((target) => target.emit('change', { info: true, external: true }));
    return { pulled, pushed, rejected };
  }

  async #readRemote() {
    const files = (await this.drive.list()).filter((f) => f.name.startsWith(TOURNAMENT) || f.name.startsWith(MATCH));
    const items = new Map(); // file name -> { fileId, doc }
    for (const file of files) {
      let doc = null;
      try {
        doc = await this.drive.read(file.id);
      } catch {
        continue; // an unreadable file is left alone
      }
      if (doc?.format !== FORMAT || !doc.item?.id) continue;
      // a file changed outside the app (or signed with another passphrase) is not trusted: ignored here, and replaced by this device's copy if it has one
      const status = this.integrity ? await this.integrity.verify(doc) : 'verified';
      const trusted = !this.integrity || status === 'verified' || (status === 'legacy' && this.integrity.verdict(status) === 'warn');
      items.set(file.name, { name: file.name, fileId: file.id, doc, rejected: !trusted, status });
    }
    return items;
  }

  #pull(remote) {
    const done = { tournaments: 0, matches: 0 };
    const tournaments = this.store.read('vk.tournaments', []);
    const infos = this.store.read('vk.matches', []);
    for (const { doc, rejected } of remote.values()) {
      if (rejected) continue;
      const item = doc.item;
      if (this.skipPull(doc.kind, item.id)) continue;
      this.onItem?.(doc.kind, item.id, doc.origin?.mine ? { as: 'owner', club: doc.origin.club ?? null } : { as: 'assigned', from: doc.origin?.club ?? null });
      if (doc.kind === 'tournament') {
        const at = tournaments.findIndex((t) => t.id === item.id);
        const local = tournaments[at];
        if (local && stamp(local) >= stamp(item)) continue;
        const startedHere = new Map((local?.fixtures ?? []).filter((f) => f.matchId).map((f) => [f.id, f.matchId]));
        for (const info of infos) if (info.tournamentId === item.id && info.fixtureId) startedHere.set(info.fixtureId, info.id);
        const fixtures = item.fixtures.map((f) => ({ ...f, matchId: startedHere.get(f.id) ?? null }));
        const keptStarted = (local?.fixtures ?? []).filter((f) => f.matchId && !fixtures.some((x) => x.id === f.id));
        const merged = { ...item, fixtures: [...fixtures, ...keptStarted] };
        if (at < 0) tournaments.push(merged);
        else tournaments[at] = merged;
        done.tournaments += 1;
      } else if (doc.kind === 'match') {
        const at = infos.findIndex((m) => m.id === item.id);
        const local = infos[at];
        if (local && (this.#hasStarted(local.id) || stamp(local) >= stamp(item))) continue;
        if (at < 0) infos.push(item);
        else infos[at] = item;
        done.matches += 1;
      }
    }
    if (done.tournaments) this.store.write('vk.tournaments', tournaments);
    if (done.matches) this.store.write('vk.matches', infos);
    return done;
  }

  async #push(remote) {
    const done = { tournaments: 0, matches: 0 };
    const send = async (name, kind, item) => {
      const known = remote.get(name);
      if (known?.rejected && !['unsigned', 'modified'].includes(known.status)) return false; // another passphrase: never overwrite their file
      if (known && !known.rejected && stamp(known.doc.item) >= stamp(item)) {
        this.onItem?.(kind, item.id, { as: 'assigned' }); // already on the server; the pull above has the real origin
        return false;
      }
      const club = this.clubOf(kind, item.id);
      const body = { format: FORMAT, kind, item, ...(club ? { club } : {}) };
      const doc = this.integrity ? await this.integrity.seal(body) : body;
      if (known) await this.drive.update(known.fileId, doc);
      else await this.drive.upload(name, doc);
      this.onItem?.(kind, item.id, { as: 'owner', club: this.clubOf(kind, item.id) ?? null });
      return true;
    };
    for (const t of this.store.read('vk.tournaments', [])) {
      if (!this.canPush('tournament', t.id)) continue;
      const plan = { ...t, updatedAt: stamp(t), fixtures: t.fixtures.map(({ matchId, ...fixture }) => ({ ...fixture, matchId: null })) }; // match ids are per device
      if (await send(`${TOURNAMENT}${t.id}.json`, 'tournament', plan)) done.tournaments += 1;
    }
    for (const m of this.#scheduledMatches()) {
      if (!this.canPush('match', m.id)) continue;
      if (await send(`${MATCH}${m.id}.json`, 'match', { ...m, updatedAt: stamp(m) })) done.matches += 1;
    }
    return done;
  }
}
