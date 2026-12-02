/**
 * Base class for everything that draws. Subclasses implement `render()` and
 * return a DOM element. Top-level components are `mount()`ed and can
 * `refresh()` themselves; child components are rendered by their parent.
 */
export class Component {
  #element = null;
  #disposers = [];

  render() {
    throw new Error(`${this.constructor.name} must implement render()`);
  }

  get element() {
    return this.#element;
  }

  mount(parent) {
    this.#element = this.render();
    parent.replaceChildren(this.#element);
    return this;
  }

  refresh() {
    if (!this.#element) return;
    const next = this.render();
    this.#element.replaceWith(next);
    this.#element = next;
  }

  /** Register an unsubscribe function to run on destroy(). */
  own(unsubscribe) {
    this.#disposers.push(unsubscribe);
    return this;
  }

  destroy() {
    this.#disposers.splice(0).forEach((dispose) => dispose());
  }
}
