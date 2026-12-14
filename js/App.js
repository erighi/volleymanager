import { h } from './core/dom.js';
import { JsonStore } from './core/Storage.js';
import { Settings } from './core/Settings.js';
import { Repository } from './core/Repository.js';
import { Router } from './core/Router.js';
import { Integrity } from './core/Integrity.js';
import { GoogleDrive } from './core/GoogleDrive.js';
import { Backend, isAuthLink } from './core/Backend.js';
import { Toast } from './ui/Toast.js';
import { EventSync } from './models/EventSync.js';
import { OnlineIndex } from './models/OnlineIndex.js';
import { Retention } from './models/Retention.js';
import { RemoteMatches } from './models/RemoteMatches.js';
import { RemoteMatchView } from './views/RemoteMatchView.js';
import { ScheduleSync } from './models/ScheduleSync.js';
import { DataVersion } from './core/DataVersion.js';
import { Updater } from './core/Updater.js';
import { UpdateNotice } from './components/UpdateNotice.js';
import { MatchLibrary } from './models/MatchLibrary.js';
import { RulesetLibrary } from './models/RulesetLibrary.js';
import { PlayerLibrary } from './models/PlayerLibrary.js';
import { TeamLibrary } from './models/TeamLibrary.js';
import { Tournament } from './models/Tournament.js';
import { VERSION } from './version.js';
import { COACH, ROLES, SCORER, SPECTATOR } from './roles/Role.js';
import { CoachHomeView } from './views/CoachHomeView.js';
import { CoachView } from './views/CoachView.js';
import { MatchView } from './views/MatchView.js';
import { NewMatchView } from './views/NewMatchView.js';
import { PlayersView } from './views/PlayersView.js';
import { NewTournamentView } from './views/NewTournamentView.js';
import { RoleSelectView } from './views/RoleSelectView.js';
import { RulesetFormView } from './views/RulesetFormView.js';
import { ScorerHomeView } from './views/ScorerHomeView.js';
import { ScorerView } from './views/ScorerView.js';
import { SpectatorHomeView } from './views/SpectatorHomeView.js';
import { SpectatorMatchView } from './views/SpectatorMatchView.js';
import { WatchView } from './views/WatchView.js';
import { CourtChooseView } from './views/CourtChooseView.js';
import { CourtQrView } from './views/CourtQrView.js';
import { CourtView } from './views/CourtView.js';
import { ScoreSheetView } from './views/ScoreSheetView.js';
import { SettingsView } from './views/SettingsView.js';
import { TeamFormView } from './views/TeamFormView.js';
import { TeamsView } from './views/TeamsView.js';
import { TournamentView } from './views/TournamentView.js';

/** The screens that differ per role. Everything else is shared. */
const ROLE_VIEWS = new Map([
  [SCORER, { home: ScorerHomeView, match: ScorerView }],
  [COACH, { home: CoachHomeView, match: CoachView }],
]);

/** Keeps the screen on while a match is open (scorers hate a dimming phone). */
class WakeLockKeeper {
  #lock = null;

  async hold() {
    try {
      this.#lock ??= await navigator.wakeLock?.request('screen');
      this.#lock?.addEventListener('release', () => (this.#lock = null));
    } catch {
      /* unsupported or denied: harmless */
    }
  }

  release() {
    this.#lock?.release();
    this.#lock = null;
  }
}

/** Composition root: builds services, wires routes, swaps views. */
export class App {
  #view = null;
  #wake = new WakeLockKeeper();
  #dismissed = new Set(); // notice ids hidden until the page is reloaded

  constructor(root, noticeRoot = null, footerRoot = null) {
    this.root = root;
    this.noticeRoot = noticeRoot;
    this.footerRoot = footerRoot;
    const store = new JsonStore();
    const players = new PlayerLibrary({ store });
    this.ctx = {
      store,
      drive: new GoogleDrive({ store }),
      backend: new Backend({ store }),
      integrity: new Integrity({ store }),
      players,
      matches: new MatchLibrary({ store, roles: ROLES.map((r) => r.id) }),
      tournaments: new Repository({ store, key: 'vk.tournaments', Model: Tournament }),
      teams: new TeamLibrary({ store, players }),
      rulesets: new RulesetLibrary({ store }),
      settings: new Settings(store),
      updater: new Updater(),
      dataVersion: new DataVersion(store),
    };
    this.ctx.schedule = new ScheduleSync({ store, drive: this.ctx.drive, integrity: this.ctx.integrity, roles: ROLES.filter((r) => !r.follows).map((r) => r.id), notify: [this.ctx.matches, this.ctx.tournaments] });
    this.ctx.online = new OnlineIndex({ store });
    this.ctx.eventSync = new EventSync({ store, backend: this.ctx.backend, matches: this.ctx.matches, online: this.ctx.online });
    // The same schedule sync, on the backend instead of Drive (the server's rules replace the file signature).
    this.ctx.retention = new Retention({ store, matches: this.ctx.matches, online: this.ctx.online, eventSync: this.ctx.eventSync, isOpen: (id) => (globalThis.location?.hash ?? '').includes(id) });
    this.ctx.remote = new RemoteMatches({ backend: this.ctx.backend, retention: this.ctx.retention });
    this.ctx.backendSchedule = new ScheduleSync({ store, drive: this.ctx.backend, roles: ROLES.filter((r) => !r.follows).map((r) => r.id), notify: [this.ctx.matches, this.ctx.tournaments], key: 'vk.backend.lastSync', onItem: (kind, id, info) => this.ctx.online.mark(kind, id, info), canPush: (kind, id) => this.ctx.online.has(kind, id), skipPull: (kind, id) => this.ctx.retention.isPurged(kind, id), clubOf: (kind, id) => this.ctx.online.clubOf(kind, id) }); // nothing leaves the device until the user publishes it
    this.ctx.dataVersion.check();
    this.ctx.updater.on('change', () => this.#renderNotice());
    this.ctx.rulesets.seedTemplates();
    this.ctx.settings.apply();
    this.ctx.matches.listenToExternalChanges();
    // Every local write of a record sends the new events soon; offline it simply waits. Scoring never waits for this.
    this.ctx.matches.on('change', (e) => e.role && !e.external && this.ctx.eventSync.push(e.role, e.id));
    globalThis.window?.addEventListener('online', () => this.#syncNow());
    this.ctx.tournaments.listenToExternalChanges();
    this.ctx.teams.listenToExternalChanges();
    this.ctx.rulesets.listenToExternalChanges();

    this.router = new Router({
      onMatch: (ViewClass, params) => this.#show(ViewClass, params),
      onMiss: () => Router.go('/'),
    });
    this.#registerRoutes();
  }

  /** '/' asks who you are; every other route lives under /<role>/. */
  #registerRoutes() {
    this.router.add('/', RoleSelectView);
    this.router.add('/court/:data', CourtChooseView); // a court's QR code lands here
    this.router.add('/remote/match/:id', RemoteMatchView, { role: SPECTATOR }); // a match kept on the server, read live and not stored here
    this.router.add('/watch/:token', WatchView); // a spectator link or QR code: join the match, then open it
    this.router
      .add(SPECTATOR.path(), SpectatorHomeView, { role: SPECTATOR })
      .add(SPECTATOR.path('tournament', ':id'), TournamentView, { role: SPECTATOR })
      .add(SPECTATOR.path('match', ':id'), SpectatorMatchView, { role: SPECTATOR });
    for (const role of ROLES) {
      const views = ROLE_VIEWS.get(role);
      this.router
        .add(role.path(), views.home, { role })
        .add(role.path('new-match'), NewMatchView, { role })
        .add(role.path('new-tournament'), NewTournamentView, { role })
        .add(role.path('tournament', ':id'), TournamentView, { role })
        .add(role.path('tournament', ':id', 'qr'), CourtQrView, { role })
        .add(role.path('match', ':id'), views.match, { role })
        .add(role.path('settings'), SettingsView, { role })
        .add(role.path('settings', 'ruleset', 'new'), RulesetFormView, { role }) // before :id
        .add(role.path('settings', 'ruleset', ':id'), RulesetFormView, { role });

      this.router.add(role.path('court', ':data'), CourtView, { role }); // the court's match list, as scorer or as coach
      if (role.scoresheet) this.router.add(role.path('match', ':id', 'scoresheet'), ScoreSheetView, { role });

      // The player and team libraries belong to the roles that manage teams.
      if (role.canManageTeams) {
        this.router
          .add(role.path('players'), PlayersView, { role })
          .add(role.path('teams'), TeamsView, { role })
          .add(role.path('teams', 'new'), TeamFormView, { role }) // before :id
          .add(role.path('teams', ':id'), TeamFormView, { role });
      }
    }
  }

  /** The running version, at the bottom of every screen. */
  #renderFooter() {
    if (!this.footerRoot) return;
    this.footerRoot.className = 'text-xs text-muted text-center tabular p-4';
    this.footerRoot.textContent = `Volley Keeper v${VERSION}`;
  }

  /** Refresh the profile (role, teams) and send whatever is waiting. All best effort. */
  async #syncNow() {
    const { backend, eventSync } = this.ctx;
    if (!backend.isConfigured) return;
    try {
      if (backend.canSync) await backend.refreshProfile();
      await eventSync.flushAll();
      this.ctx.retention.sweep();
    } catch {
      /* offline or signed out: the events stay on the device */
    }
  }

  /** The link in a Supabase email lands here with tokens in the address: take them, clean the address, finish the sign-in. */
  async #finishSignIn(href) {
    const { backend } = this.ctx;
    if (!backend.isConfigured) {
      Toast.error('Enter the project URL and the anon key under Settings > Live sync, then open the link again.');
      return;
    }
    const result = await backend.completeFromUrl(href);
    if (result.status === 'signedIn') {
      Toast.show('Signed in');
      this.#syncNow();
    } else if (result.status === 'error') Toast.error(result.message);
    this.#renderNotice();
  }

  start() {
    const arrival = globalThis.location?.href ?? '';
    if (isAuthLink(arrival)) {
      globalThis.history?.replaceState(null, '', `${globalThis.location.pathname}#/`); // the router must not see the tokens
      this.#finishSignIn(arrival);
    }
    this.#syncNow();
    this.ctx.retention.sweep();
    this.ctx.eventSync.on('change', () => this.ctx.retention.sweep()); // a match that has just been fully uploaded can go
    globalThis.setInterval?.(() => this.ctx.retention.sweep(), 5 * 60 * 1000);
    this.#renderFooter();
    this.router.start();
    this.#renderNotice();
    this.ctx.updater.start();
  }

  /** The bar above every screen: a newer version ready, or data from a newer version. */
  #renderNotice() {
    if (!this.noticeRoot) return;
    const { updater, dataVersion } = this.ctx;
    this.noticeRoot.replaceChildren(
      new UpdateNotice({
        updater,
        dataVersion,
        dismissed: this.#dismissed,
        onDismiss: (id) => {
          this.#dismissed.add(id);
          this.#renderNotice();
        },
      }).render(),
    );
  }

  #show(ViewClass, params) {
    this.#view?.destroy();
    this.#view = null;
    try {
      this.#view = new ViewClass(this.ctx, params);
      this.#view.mount(this.root);
      document.title = this.#view.title;
    } catch (error) {
      // Never stay silently on the previous screen: say what failed and offer a way out.
      console.error(error);
      this.#view?.destroy();
      this.#view = null;
      this.root.replaceChildren(
        h(
          'main',
          { class: 'flex col gap-3 p-4 mx-auto w-full max-w-sm min-h-screen justify-center', role: 'alert' },
          h('h1', { class: 'text-xl bold' }, 'This screen could not open'),
          h('p', { class: 'text-sm text-muted' }, String(error?.message ?? error)),
          h('a', { class: 'btn btn-primary', href: '#/' }, 'Back to the start'),
        ),
      );
    }
    window.scrollTo(0, 0);
    // Match screens (scorer / coach) keep the display on; everything else lets it sleep.
    if (this.#view instanceof MatchView) this.#wake.hold();
    else this.#wake.release();
  }
}
