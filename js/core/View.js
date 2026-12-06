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

  /** Matches as THIS role records them (shared info + this role's own record). A read-only role sees the record it follows. */
  get matches() {
    return this.ctx.matches.forRole(this.role.follows ?? this.role);
  }

  get title() {
    return 'Volley Keeper';
  }
}
