import { JsonStore } from './core/Storage.js';
import { Settings } from './core/Settings.js';
import { Repository } from './core/Repository.js';
import { Router } from './core/Router.js';
import { DataVersion } from './core/DataVersion.js';
import { Updater } from './core/Updater.js';
import { UpdateNotice } from './components/UpdateNotice.js';
import { MatchLibrary } from './models/MatchLibrary.js';
import { RulesetLibrary } from './models/RulesetLibrary.js';
import { Team } from './models/Team.js';
import { Tournament } from './models/Tournament.js';
import { COACH, ROLES, SCORER, SPECTATOR } from './roles/Role.js';
import { CoachHomeView } from './views/CoachHomeView.js';
import { CoachView } from './views/CoachView.js';
import { MatchView } from './views/MatchView.js';
import { NewMatchView } from './views/NewMatchView.js';
import { NewTournamentView } from './views/NewTournamentView.js';
import { RoleSelectView } from './views/RoleSelectView.js';
import { RulesetFormView } from './views/RulesetFormView.js';
import { ScorerHomeView } from './views/ScorerHomeView.js';
import { ScorerView } from './views/ScorerView.js';
import { SpectatorView } from './views/SpectatorView.js';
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

  constructor(root, noticeRoot = null) {
    this.root = root;
    this.noticeRoot = noticeRoot;
    const store = new JsonStore();
    this.ctx = {
      matches: new MatchLibrary({ store, roles: ROLES.map((r) => r.id) }),
      tournaments: new Repository({ store, key: 'vk.tournaments', Model: Tournament }),
      teams: new Repository({ store, key: 'vk.teams', Model: Team }),
      rulesets: new RulesetLibrary({ store }),
      settings: new Settings(store),
      updater: new Updater(),
      dataVersion: new DataVersion(store),
    };
    this.ctx.dataVersion.check();
    this.ctx.updater.on('change', () => this.#renderNotice());
    this.ctx.rulesets.seedTemplates();
    this.ctx.settings.apply();
    this.ctx.matches.listenToExternalChanges();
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
    this.router.add(SPECTATOR.path(), SpectatorView, { role: SPECTATOR });
    for (const role of ROLES) {
      const views = ROLE_VIEWS.get(role);
      this.router
        .add(role.path(), views.home, { role })
        .add(role.path('new-match'), NewMatchView, { role })
        .add(role.path('new-tournament'), NewTournamentView, { role })
        .add(role.path('tournament', ':id'), TournamentView, { role })
        .add(role.path('match', ':id'), views.match, { role })
        .add(role.path('settings'), SettingsView, { role })
        .add(role.path('settings', 'ruleset', 'new'), RulesetFormView, { role }) // before :id
        .add(role.path('settings', 'ruleset', ':id'), RulesetFormView, { role });

      // The team library belongs to the roles that manage teams.
      if (role.canManageTeams) {
        this.router
          .add(role.path('teams'), TeamsView, { role })
          .add(role.path('teams', 'new'), TeamFormView, { role }) // before :id
          .add(role.path('teams', ':id'), TeamFormView, { role });
      }
    }
  }

  start() {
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
    this.#view = new ViewClass(this.ctx, params);
    this.#view.mount(this.root);
    document.title = this.#view.title;
    window.scrollTo(0, 0);
    // Match screens (scorer / coach) keep the display on; everything else lets it sleep.
    if (this.#view instanceof MatchView) this.#wake.hold();
    else this.#wake.release();
  }
}
