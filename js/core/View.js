import { Component } from './Component.js';

/** A routed screen. `ctx` carries the shared services (repos, store, toast). */
export class View extends Component {
  constructor(ctx, params = {}) {
    super();
    this.ctx = ctx;
    this.params = params;
  }

  /** The Role this screen was opened under (null on the role picker). */
  get role() {
    return this.params.role ?? null;
  }

  get title() {
    return 'Volley Keeper';
  }
}
