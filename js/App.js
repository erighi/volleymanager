import { JsonStore } from './core/Storage.js';
import { Repository } from './core/Repository.js';
import { Router } from './core/Router.js';
import { Match } from './models/Match.js';
import { Tournament } from './models/Tournament.js';
import { CoachView } from './views/CoachView.js';
import { HomeView } from './views/HomeView.js';
import { MatchView } from './views/MatchView.js';
import { NewMatchView } from './views/NewMatchView.js';
import { NewTournamentView } from './views/NewTournamentView.js';
import { ScorerView } from './views/ScorerView.js';
import { TournamentView } from './views/TournamentView.js';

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
    };
    this.ctx.matches.listenToExternalChanges();
    this.ctx.tournaments.listenToExternalChanges();

    this.router = new Router({
      onMatch: (ViewClass, params) => this.#show(ViewClass, params),
      onMiss: () => Router.go('/'),
    })
      .add('/', HomeView)
      .add('/new-match', NewMatchView)
      .add('/new-tournament', NewTournamentView)
      .add('/tournament/:id', TournamentView)
      .add('/match/:id', ScorerView)
      .add('/match/:id/scorer', ScorerView)
      .add('/match/:id/coach', CoachView);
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
