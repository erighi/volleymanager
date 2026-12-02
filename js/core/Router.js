/**
 * Tiny hash router: `/scorer/match/:id` style patterns with named params.
 * `add()` takes optional `meta` (e.g. the Role) that is merged into the params.
 */
export class Router {
  #routes = [];

  constructor({ onMatch, onMiss }) {
    this.onMatch = onMatch;
    this.onMiss = onMiss;
  }

  add(pattern, handler, meta = {}) {
    const source = pattern.replace(/:([a-zA-Z]+)/g, '(?<$1>[^/]+)');
    this.#routes.push({ regex: new RegExp(`^${source}$`), handler, meta });
    return this;
  }

  start() {
    window.addEventListener('hashchange', () => this.resolve());
    this.resolve();
  }

  resolve() {
    const path = window.location.hash.slice(1) || '/';
    for (const { regex, handler, meta } of this.#routes) {
      const match = regex.exec(path);
      if (match) return this.onMatch(handler, { ...meta, ...match.groups });
    }
    return this.onMiss(path);
  }

  static go(path) {
    window.location.hash = path;
  }
}
