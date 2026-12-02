import { Component } from '../core/Component.js';
import { h } from '../core/dom.js';

/** Controlled tab bar. The parent owns `active` and re-renders on change. */
export class Tabs extends Component {
  constructor({ tabs, active, onChange }) {
    super();
    Object.assign(this, { tabs, active, onChange });
  }

  render() {
    return h(
      'div',
      { class: 'flex border-b bg-surface', role: 'tablist' },
      this.tabs.map(({ id, label }) =>
        h(
          'button',
          {
            class: 'tab',
            role: 'tab',
            'aria-selected': id === this.active ? 'true' : 'false',
            onClick: () => this.onChange(id),
          },
          label,
        ),
      ),
    );
  }
}
