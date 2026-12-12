import { h } from '../core/dom.js';
import { Router } from '../core/Router.js';
import { View } from '../core/View.js';
import { SPECTATOR } from '../roles/Role.js';

/**
 * A spectator link or QR code (#/watch/<token>) lands here: no account, no role picker. The token joins the
 * match (public info and public events are fetched), then the normal spectator board opens and follows it live.
 */
export class WatchView extends View {
  #error = '';

  get title() {
    return 'Watch a match';
  }

  constructor(ctx, params) {
    super(ctx, params);
    this.#join();
  }

  async #join() {
    try {
      const { matchId, stop } = await this.ctx.eventSync.follow(this.params.token);
      stop(); // the match screen follows it from here
      Router.go(SPECTATOR.path('match', matchId));
    } catch (error) {
      this.#error = error.message;
      this.refresh();
    }
  }

  render() {
    return h(
      'main',
      { class: 'flex col gap-4 p-4 items-center text-center mx-auto w-full max-w-lg min-h-screen justify-center', role: this.#error ? 'alert' : 'status' },
      h('h1', { class: 'bold' }, this.#error ? 'This link could not be opened' : 'Joining the match…'),
      this.#error ? h('p', { class: 'text-muted' }, this.#error) : h('p', { class: 'text-muted' }, 'Fetching the score.'),
      this.#error ? h('a', { class: 'btn btn-primary', href: '#/' }, 'Home') : null,
    );
  }
}
