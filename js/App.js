import { JsonStore } from './core/Storage.js';
import { Settings } from './core/Settings.js';
import { Repository } from './core/Repository.js';
import { Router } from './core/Router.js';
import { Match } from './models/Match.js';
import { RulesetLibrary } from './models/RulesetLibrary.js';
import { Tournament } from './models/Tournament.js';
import { COACH, ROLES, SCORER } from './roles/Role.js';
import { CoachHomeView } from './views/CoachHomeView.js';
import { CoachView } from './views/CoachView.js';
import { MatchView } from './views/MatchView.js';
import { NewMatchView } from './views/NewMatchView.js';
import { NewTournamentView } from './views/NewTournamentView.js';
import { RoleSelectView } from './views/RoleSelectView.js';
import { RulesetFormView } from './views/RulesetFormView.js';
import { ScorerHomeView } from './views/ScorerHomeView.js';
import { ScorerView } from './views/ScorerView.js';
import { SettingsView } from './views/SettingsView.js';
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

  constructor(root) {
    this.root = root;
    const store = new JsonStore();
    this.ctx = {
      matches: new Repository({ store, key: 'vk.matches', Model: Match }),
      tournaments: new Repository({ store, key: 'vk.tournaments', Model: Tournament }),
      rulesets: new RulesetLibrary({ store }),
      settings: new Settings(store),
    };
    this.ctx.rulesets.seedTemplates();
    this.ctx.settings.apply();
    this.ctx.matches.listenToExternalChanges();
    this.ctx.tournaments.listenToExternalChanges();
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
    }
  }

  start() {
    this.router.start();
    this.#registerServiceWorker();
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

  #registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}
