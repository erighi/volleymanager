/** Tiny hash router: `/match/:id/scorer` style patterns with named params. */
export class Router {
  #routes = [];

  constructor({ onMatch, onMiss }) {
    this.onMatch = onMatch;
    this.onMiss = onMiss;
  }

  add(pattern, handler) {
    const source = pattern.replace(/:([a-zA-Z]+)/g, '(?<$1>[^/]+)');
    this.#routes.push({ regex: new RegExp(`^${source}$`), handler });
    return this;
  }

  start() {
    window.addEventListener('hashchange', () => this.resolve());
    this.resolve();
  }

  resolve() {
    const path = window.location.hash.slice(1) || '/';
    for (const { regex, handler } of this.#routes) {
      const match = regex.exec(path);
      if (match) return this.onMatch(handler, { ...match.groups });
    }
    return this.onMiss(path);
  }

  static go(path) {
    window.location.hash = path;
  }
}
