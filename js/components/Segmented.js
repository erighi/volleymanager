import { Component } from '../core/Component.js';
import { h } from '../core/dom.js';

/** Single-choice button group (radiogroup). The parent owns `value` and re-renders on change. */
export class Segmented extends Component {
  constructor({ label, options, value, onChange }) {
    super();
    Object.assign(this, { label, options, value, onChange });
  }

  render() {
    return h(
      'div',
      { class: 'seg', role: 'radiogroup', 'aria-label': this.label },
      this.options.map(({ id, label }) =>
        h(
          'button',
          {
            class: 'seg-item',
            type: 'button',
            role: 'radio',
            'aria-checked': id === this.value ? 'true' : 'false',
            onClick: () => id !== this.value && this.onChange(id),
          },
          label,
        ),
      ),
    );
  }
}
