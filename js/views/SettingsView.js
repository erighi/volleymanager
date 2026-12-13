import { h } from '../core/dom.js';
import { THEMES, VIEW_TYPES } from '../core/Settings.js';
import { View } from '../core/View.js';
import { Segmented } from '../components/Segmented.js';
import { describeUpdate } from '../components/UpdateNotice.js';
import { attempt } from './formKit.js';
import { Integrity, STATUS } from '../core/Integrity.js';
import { Backup } from '../models/Backup.js';
import { Modal } from '../ui/Modal.js';
import { Toast } from '../ui/Toast.js';

/** Preferences and rulesets. Identical for both roles; links stay inside the role. */
export class SettingsView extends View {
  constructor(ctx, params) {
    super(ctx, params);
    this.own(ctx.updater.on('change', () => this.refresh()))
      .own(ctx.settings.on('change', () => this.refresh()))
      .own(ctx.rulesets.on('change', () => this.refresh()));
  }

  get title() {
    return 'Settings';
  }

  render() {
    return h(
      'main',
      { class: `side-${this.role.id} flex col gap-5 p-4 mx-auto w-full max-w-lg` },
      h(
        'header',
        { class: 'flex items-center gap-2' },
        h('a', { class: 'btn btn-ghost btn-back', href: this.role.href(), 'aria-label': 'Back' }, '←'),
        h('h1', { class: 'bold grow' }, 'Settings'),
        h('span', { class: 'chip chip-role' }, `${this.role.icon} ${this.role.label}`),
      ),
      this.#appearance(),
      this.#rulesets(),
      Backup.supports(this.role.id) ? this.#backup() : null,
      this.#online(),
      this.#about(),
    );
  }


  /** A scorer holds assigned matches for their organizer: they are left out of every export and backup. A coach's own data is theirs, so nothing is withheld for a coach. */
  #withheld() {
    const online = this.ctx.online;
    return this.role.id === 'scorer' && online ? { matches: online.restrictedIds('match'), tournaments: online.restrictedIds('tournament') } : { matches: [], tournaments: [] };
  }

  /** Live sync: the project URL and public key, sign-in with an emailed code, what is waiting to be sent. */
  #online() {
    const { backend, eventSync } = this.ctx;
    const url = h('input', { class: 'input', type: 'url', 'aria-label': 'Project URL', placeholder: 'https://abcd.supabase.co', value: backend.url, autocomplete: 'off' });
    const key = h('input', { class: 'input', type: 'text', 'aria-label': 'Anon key', placeholder: 'public anon key', value: backend.anonKey, autocomplete: 'off' });
    const email = h('input', { class: 'input', type: 'email', 'aria-label': 'Email', autocomplete: 'email' });
    const code = h('input', { class: 'input', type: 'text', inputmode: 'numeric', 'aria-label': 'Code from the email', autocomplete: 'one-time-code' });
    const run = async (button, work) => {
      button.disabled = true;
      try {
        backend.configure({ url: url.value, anonKey: key.value });
        await work();
      } catch (error) {
        Toast.error(error.message);
      } finally {
        button.disabled = false;
      }
    };
    const send = h('button', { class: 'btn btn-sm', onClick: () => run(send, async () => { await backend.sendCode(email.value); Toast.show('Code sent. Type it below.'); }) }, 'Email me a code');
    const verify = h('button', { class: 'btn btn-primary btn-sm', onClick: () => run(verify, async () => { await backend.verifyCode(email.value, code.value); Toast.show('Signed in'); this.refresh(); }) }, 'Sign in');
    const syncNow = h('button', { class: 'btn btn-sm grow', onClick: () => run(syncNow, async () => {
      await backend.refreshProfile();
      const sent = await eventSync.flushAll();
      const { pulled, pushed } = await this.ctx.backendSchedule.sync();
      const count = (o) => o.tournaments + o.matches;
      Toast.show(`Sent ${sent.reduce((n, r) => n + r.accepted, 0)} events. Schedule: ${count(pulled)} received, ${count(pushed)} sent`);
      this.refresh();
    }) }, 'Sync now');
    const waiting = eventSync.unsynced();
    const profile = backend.profile;
    return h(
      'section',
      { class: 'card flex col gap-2', 'aria-label': 'Live sync' },
      h('h2', { class: 'text-sm upper text-muted bold' }, 'Live sync'),
      h('span', { class: 'text-xs text-muted' }, 'Shares a match between devices through your Supabase project. Scoring works without it: events wait on this device until they can be sent. Use the anon (public) key only.'),
      h('label', { class: 'flex col gap-1' }, h('span', { class: 'text-sm text-muted' }, 'Project URL'), url),
      h('label', { class: 'flex col gap-1' }, h('span', { class: 'text-sm text-muted' }, 'Anon key'), key),
      profile
        ? h('div', { class: 'flex col gap-2' },
            h('span', { class: 'text-sm', 'aria-label': 'Signed in as' }, `Signed in as ${profile.displayName || 'you'} (${profile.role})`),
            h('div', { class: 'flex gap-2' }, syncNow, h('button', { class: 'btn btn-ghost btn-sm', onClick: async () => { await backend.signOut(); this.refresh(); } }, 'Sign out')))
        : h('div', { class: 'flex col gap-2' },
            h('label', { class: 'flex col gap-1' }, h('span', { class: 'text-sm text-muted' }, 'Email (an admin must have invited you)'), email),
            send,
            h('span', { class: 'text-xs text-muted' }, 'The email should contain a code to type below. If it only has a link, the Magic link email template in your Supabase project needs {{ .Token }} (see the README).'),
            h('label', { class: 'flex col gap-1' }, h('span', { class: 'text-sm text-muted' }, 'Code from the email'), code),
            verify),
      waiting.length
        ? h('span', { class: 'text-xs text-danger', role: 'status', 'aria-label': 'Waiting to send' }, `${waiting.reduce((n, w) => n + w.pending + w.rejected.length, 0)} events waiting or refused on this device. Open the match to see why.`)
        : null,
    );
  }

  /** Backup and recovery: this role's data as a JSON file, and the way back in. */
  #backup() {
    const { store } = this.ctx;
    const role = this.role.id;
    const exclude = this.#withheld();
    const matches = this.ctx.matches.infos().filter((m) => !exclude.matches.includes(m.id));
    const pick = h(
      'select',
      { class: 'input', 'aria-label': 'Match to export' },
      matches.map((m) => h('option', { value: m.id }, `${m.home.name} vs ${m.away.name}`)),
    );
    const own = role === 'coach' ? 'your scouting records, players and teams' : 'the official match records';
    return h(
      'section',
      { class: 'card flex col gap-3', 'aria-label': 'Backup and recovery' },
      h('h2', { class: 'text-sm upper text-muted bold' }, 'Backup and recovery'),
      h('p', { class: 'text-sm' }, `The ${this.role.label} backup holds ${own}, plus the matches, tournaments and rulesets they belong to. Scores and stats are rebuilt by replaying the saved events when you import it.`),
      h('button', { class: 'btn btn-primary btn-sm', onClick: () => this.#download(Backup.create(store, role, { exclude })) }, 'Export all data'),
      matches.length
        ? h('div', { class: 'flex gap-2' }, h('div', { class: 'grow' }, pick), h('button', { class: 'btn btn-sm', onClick: () => this.#download(Backup.create(store, role, { matchId: pick.value, exclude })) }, 'Export match'))
        : null,
      h('label', { class: 'btn btn-sm self-center' }, 'Import a backup', h('input', { type: 'file', accept: 'application/json,.json', class: 'file-hidden', 'aria-label': 'Backup file', onChange: (e) => this.#import(e.target) })),
      h('span', { class: 'text-xs text-muted' }, 'Importing adds to this device. Matches with the same id are replaced by the file; nothing else is removed. Matches and tournaments assigned to you by an organizer are never included: they belong to the organizer.'),
      this.#protection(),
      this.#drive(),
    );
  }

  /** File protection: every saved file carries a checksum; a passphrase adds a signature only this club can make. */
  #protection() {
    const { integrity } = this.ctx;
    const input = h('input', { class: 'input', type: 'password', 'aria-label': 'Passphrase', autocomplete: 'new-password', placeholder: integrity.hasPassphrase ? '•••••••• (set)' : 'At least 8 characters' });
    return h(
      'div',
      { class: 'flex col gap-2', 'aria-label': 'File protection' },
      h('h3', { class: 'text-sm bold' }, 'File protection'),
      h('span', { class: 'text-xs text-muted' }, integrity.hasPassphrase
        ? 'On: files are signed with your passphrase. Files that were edited outside the app, unsigned, or signed with another passphrase are refused.'
        : 'Files carry a checksum, so edits made outside the app are noticed. Set a passphrase to also sign them, so nobody without it can change a file and fix the checksum.'),
      h('label', { class: 'flex col gap-1' }, h('span', { class: 'text-sm text-muted' }, 'Passphrase (the same on every device; it cannot be recovered)'), input),
      h(
        'div',
        { class: 'flex gap-2' },
        h('button', { class: 'btn btn-sm grow', onClick: () => {
          try {
            integrity.setPassphrase(input.value);
            Toast.show('Passphrase saved. New files are signed.');
            this.refresh();
          } catch (error) {
            Toast.error(error.message);
          }
        } }, integrity.hasPassphrase ? 'Change passphrase' : 'Set passphrase'),
        integrity.hasPassphrase ? h('button', { class: 'btn btn-ghost btn-sm', onClick: () => { integrity.clearPassphrase(); this.refresh(); } }, 'Remove') : null,
      ),
    );
  }

  /** Google Drive: back up into one dedicated folder and restore from it. Needs a connection and a Google client id. */
  #drive() {
    const { drive, store } = this.ctx;
    const role = this.role.id;
    const clientId = h('input', { class: 'input', type: 'text', 'aria-label': 'Google client id', placeholder: '123-abc.apps.googleusercontent.com', value: drive.clientId, autocomplete: 'off' });
    const folder = h('input', { class: 'input', type: 'text', 'aria-label': 'Drive folder name', value: drive.folderName });
    const run = async (button, work) => {
      button.disabled = true;
      try {
        drive.configure({ clientId: clientId.value, folderName: folder.value });
        await work();
      } catch (error) {
        Toast.error(error.message);
      } finally {
        button.disabled = false;
      }
    };
    const backUp = h('button', { class: 'btn btn-primary btn-sm grow', onClick: () => run(backUp, async () => {
      const backup = await this.ctx.integrity.seal(Backup.create(store, role, { exclude: this.#withheld() }));
      const file = await drive.upload(Backup.fileName(backup), backup);
      Toast.show(`Saved ${file.name} in the Drive folder "${drive.folderName}"`);
    }) }, 'Back up to Drive');
    const restore = h('button', { class: 'btn btn-sm grow', onClick: () => run(restore, async () => {
      const files = (await drive.list()).filter((f) => f.name.startsWith(`volley-keeper-${role}`));
      if (!files.length) {
        Toast.show(`No ${this.role.label} backups in "${drive.folderName}" yet.`);
        return;
      }
      Modal.open('Restore from Drive', (close) =>
        h(
          'div',
          { class: 'flex col gap-2' },
          files.map((f) =>
            h('button', { class: 'btn btn-sm', onClick: async () => {
              try {
                const json = await drive.read(f.id);
                close();
                this.#confirmImport(json);
              } catch (error) {
                Toast.error(error.message);
              }
            } }, `${f.name} · ${new Date(f.createdTime).toLocaleString()}`),
          ),
        ),
      );
    }) }, 'Restore from Drive');
    const syncSchedule = h('button', { class: 'btn btn-sm', onClick: () => run(syncSchedule, async () => {
      const { pulled, pushed, rejected } = await this.ctx.schedule.sync();
      const count = (o) => o.tournaments + o.matches;
      if (rejected.length) Toast.error(`${rejected.length} file${rejected.length === 1 ? ' was' : 's were'} skipped: changed outside the app, unsigned, or signed with another passphrase.`);
      else Toast.show(count(pulled) || count(pushed) ? `Schedule synced: ${count(pulled)} received, ${count(pushed)} sent` : 'Schedule already up to date');
      this.refresh();
    }) }, 'Sync schedule with Drive');
    return h(
      'div',
      { class: 'flex col gap-2', 'aria-label': 'Google Drive' },
      h('h3', { class: 'text-sm bold' }, 'Google Drive'),
      h('span', { class: 'text-xs text-muted' }, 'Saves into one folder that this app creates; it cannot see anything else in your Drive. Needs a connection and a Google OAuth client id (Google Cloud Console, type "Web application", with this site as an authorised origin).'),
      h('label', { class: 'flex col gap-1' }, h('span', { class: 'text-sm text-muted' }, 'Google client id'), clientId),
      h('label', { class: 'flex col gap-1' }, h('span', { class: 'text-sm text-muted' }, 'Folder name'), folder),
      h('div', { class: 'flex gap-2' }, backUp, restore),
      h('h3', { class: 'text-sm bold pt-2' }, 'Schedule on all devices'),
      h('span', { class: 'text-xs text-muted' }, 'Shares tournaments (teams, fixtures, dates, courts) and matches not yet started through the Drive folder, so every device sees the same plan. Scores stay on the device that scored them: use the backup for those. The later change wins; deleting is not synced.'),
      syncSchedule,
      h('span', { class: 'text-xs text-muted', 'aria-label': 'Last sync' }, this.ctx.schedule.lastSync ? `Last synced ${new Date(this.ctx.schedule.lastSync).toLocaleString()}` : 'Not synced yet'),
      drive.hasFolder
        ? h('button', { class: 'btn btn-ghost btn-sm self-center', onClick: () => { drive.disconnect(); this.refresh(); } }, 'Disconnect')
        : null,
    );
  }

  async #download(backup) {
    backup = await this.ctx.integrity.seal(backup); // checksum, and signature when a passphrase is set
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    const link = h('a', { href: url, download: Backup.fileName(backup) });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    Toast.show(`Saved ${Backup.fileName(backup)}`);
  }

  async #import(input) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    let json = null;
    try {
      json = JSON.parse(await file.text());
    } catch {
      Toast.error('That file is not valid JSON.');
      return;
    }
    this.#confirmImport(json);
  }

  /** Check a parsed backup and ask before merging it into this device. */
  async #confirmImport(json) {
    const { store, integrity } = this.ctx;
    const status = await integrity.verify(json);
    const verdict = integrity.verdict(status);
    if (verdict === 'refuse') {
      Toast.error(`Not imported. ${Integrity.describe(status)}`);
      return;
    }
    const report = Backup.inspect(store, json, this.role.id);
    if (!report.ok) {
      Toast.error(report.error);
      return;
    }
    const { counts } = report;
    const lines = [`${counts.matches} match${counts.matches === 1 ? '' : 'es'} (${counts.events} recorded events)`, ...['tournaments', 'players', 'teams', 'rulesets'].filter((k) => counts[k]).map((k) => `${counts[k]} ${k}`)];
    Modal.open('Import this backup?', (close) =>
      h(
        'div',
        { class: 'flex col gap-3' },
        verdict === 'warn' ? h('p', { class: 'text-sm bold text-danger', role: 'alert' }, `${Integrity.describe(status)} Check it is the file you expect.`) : h('p', { class: 'text-sm text-muted' }, status === STATUS.VERIFIED ? '✓ Checked: the file is intact.' : ''),
        h('p', { class: 'text-sm text-muted' }, `Made ${new Date(report.exportedAt).toLocaleString()}`),
        h('ul', { class: 'text-sm' }, lines.map((l) => h('li', {}, l))),
        report.replaces ? h('p', { class: 'text-sm bold' }, `${report.replaces} match${report.replaces === 1 ? '' : 'es'} already on this device will be replaced by the file's version.`) : null,
        h(
          'button',
          {
            class: 'btn btn-primary',
            onClick: () => {
              try {
                Backup.restore(store, json, this.role.id);
              } catch (error) {
                Toast.error(error.message);
                return;
              }
              close();
              window.location.reload(); // the libraries cache their rows: start clean on the restored data
            },
          },
          verdict === 'warn' ? 'Import anyway' : 'Import',
        ),
      ),
    );
  }

  #about() {
    const { updater, dataVersion } = this.ctx;
    const state = updater.state;
    const canInstall = state.status === 'available' || state.status === 'reload';
    return h(
      'section',
      { class: 'card flex col gap-3', 'aria-label': 'About' },
      h('h2', { class: 'text-sm upper text-muted bold' }, 'About'),
      h(
        'div',
        { class: 'flex items-center justify-between' },
        h('span', { class: 'bold' }, 'Volley Keeper'),
        h('span', { class: 'chip tabular', 'aria-label': 'Running version' }, `v${state.running}`),
      ),
      h('p', { class: 'text-sm', 'aria-live': 'polite' }, describeUpdate(state)),
      dataVersion.isNewerThanApp
        ? h('p', { class: 'text-sm text-danger' }, `Saved data comes from version ${dataVersion.previous}, newer than this app.`)
        : null,
      h(
        'div',
        { class: 'flex gap-2' },
        h(
          'button',
          { class: 'btn btn-sm grow', disabled: state.status === 'checking' || state.status === 'unsupported', onClick: () => updater.check() },
          'Check for updates',
        ),
        canInstall
          ? h('button', { class: 'btn btn-primary btn-sm grow', onClick: () => updater.apply() }, state.status === 'reload' ? 'Reload' : 'Update now')
          : null,
      ),
      h('span', { class: 'text-xs text-muted' }, 'Versions follow semantic versioning (major.minor.patch). The app works offline; updating needs a connection.'),
    );
  }

  #appearance() {
    const { settings } = this.ctx;
    return h(
      'section',
      { class: 'card flex col gap-4', 'aria-label': 'Appearance' },
      h('h2', { class: 'text-sm upper text-muted bold' }, 'Appearance'),
      h(
        'div',
        { class: 'flex col gap-2' },
        h('span', { class: 'text-sm' }, 'Theme'),
        new Segmented({
          label: 'Theme',
          options: THEMES,
          value: settings.theme,
          onChange: (theme) => settings.set({ theme }),
        }).render(),
      ),
      h(
        'div',
        { class: 'flex col gap-2' },
        h('span', { class: 'text-sm' }, 'View type'),
        new Segmented({
          label: 'View type',
          options: VIEW_TYPES,
          value: settings.viewType,
          onChange: (viewType) => settings.set({ viewType }),
        }).render(),
        h('span', { class: 'text-xs text-muted' }, 'Compact tightens spacing. More view types will be added after testing.'),
      ),
      h(
        'div',
        { class: 'flex col gap-2' },
        h('span', { class: 'text-sm' }, 'Player names on the court'),
        new Segmented({
          label: 'Player names on the court',
          options: [{ id: 'off', label: 'Numbers only' }, { id: 'on', label: 'Numbers and names' }],
          value: settings.showNames ? 'on' : 'off',
          onChange: (id) => settings.set({ showNames: id === 'on' }),
        }).render(),
        h('span', { class: 'text-xs text-muted' }, 'The shirt number is what you read during play. Names can be shown under it on every court and lineup.'),
      ),
    );
  }

  #rulesets() {
    const { rulesets } = this.ctx;
    return h(
      'section',
      { class: 'flex col gap-3', 'aria-label': 'Rulesets' },
      h(
        'div',
        { class: 'flex items-center justify-between gap-3' },
        h('h2', { class: 'text-sm upper text-muted bold' }, 'Match rulesets'),
        h('a', { class: 'btn btn-side btn-sm', href: this.role.href('settings', 'ruleset', 'new') }, 'New ruleset'),
      ),
      h(
        'p',
        { class: 'text-xs text-muted' },
        'Pick a ruleset when you create a match or tournament. Changing a ruleset later never alters matches that already exist.',
      ),
      rulesets.all().map((ruleset) => this.#card(ruleset)),
      h(
        'button',
        {
          class: 'btn btn-sm btn-ghost self-center',
          onClick: () => {
            if (!confirm('Restore the SADVA and HVA templates to their original values?')) return;
            rulesets.restoreTemplates();
            Toast.show('Templates restored');
          },
        },
        'Restore SADVA and HVA templates',
      ),
    );
  }

  #card(ruleset) {
    const { rulesets } = this.ctx;
    const badge = ruleset.builtIn ? 'Built-in' : ruleset.template ? 'Template' : null;
    return h(
      'article',
      { class: 'card flex col gap-2' },
      h(
        'div',
        { class: 'flex items-center gap-2' },
        h('span', { class: 'bold grow truncate' }, ruleset.name),
        badge ? h('span', { class: 'chip' }, badge) : null,
      ),
      ruleset.description ? h('p', { class: 'text-sm text-muted' }, ruleset.description) : null,
      h('p', { class: 'text-sm tabular' }, ruleset.config.summary()),
      h(
        'div',
        { class: 'flex gap-2 wrap' },
        h(
          'a',
          { class: 'btn btn-sm grow', href: this.role.href('settings', 'ruleset', ruleset.id) },
          ruleset.locked ? 'View' : 'Edit',
        ),
        h(
          'button',
          {
            class: 'btn btn-sm grow',
            onClick: () => {
              const copy = attempt(() => rulesets.duplicate(ruleset.id));
              if (copy) Toast.show(`Created "${copy.name}"`);
            },
          },
          'Duplicate',
        ),
        ruleset.locked
          ? null
          : h(
              'button',
              {
                class: 'btn btn-sm btn-danger',
                'aria-label': `Delete ${ruleset.name}`,
                onClick: () => confirm(`Delete "${ruleset.name}"?`) && rulesets.remove(ruleset.id),
              },
              'Delete',
            ),
      ),
    );
  }
}
