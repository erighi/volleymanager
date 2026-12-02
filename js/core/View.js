import { Component } from './Component.js';

/** A routed screen. `ctx` carries the shared services (repos, store, toast). */
export class View extends Component {
  constructor(ctx, params = {}) {
    super();
    this.ctx = ctx;
    this.params = params;
  }

  get title() {
    return 'Volley Keeper';
  }
}
