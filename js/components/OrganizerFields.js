import { Component } from '../core/Component.js';
import { h } from '../core/dom.js';
import { shrinkImage } from '../core/image.js';
import { Toast } from '../ui/Toast.js';

/**
 * The organizer of a match or tournament: a name and an optional logo (picked from the device and
 * shrunk to a small image). Used by the match details and the new-tournament form.
 */
export class OrganizerFields extends Component {
  #name;
  #logo;
  #preview;
  #remove;

  constructor({ organizer = '', organizerLogo = '' } = {}) {
    super();
    this.#logo = organizerLogo;
    this.#name = h('input', { class: 'input', value: organizer, placeholder: 'e.g. County Volleyball League', 'aria-label': 'Organizer' });
    this.#preview = h('img', { class: 'logo-preview', alt: 'Organizer logo' });
    this.#remove = h('button', { class: 'btn btn-sm', type: 'button', onClick: () => this.#set('') }, 'Remove logo');
    this.#set(organizerLogo);
  }

  #set(dataUrl) {
    this.#logo = dataUrl;
    this.#preview.hidden = !dataUrl;
    this.#remove.hidden = !dataUrl;
    if (dataUrl) this.#preview.src = dataUrl;
    else this.#preview.removeAttribute('src');
  }

  render() {
    const pick = h('input', {
      type: 'file',
      accept: 'image/*',
      'aria-label': 'Organizer logo',
      onChange: async (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        try {
          this.#set(await shrinkImage(file));
        } catch (error) {
          Toast.error(error.message);
        }
      },
    });
    return h(
      'div',
      { class: 'flex col gap-2' },
      h('label', { class: 'flex col gap-1' }, h('span', { class: 'text-sm text-muted' }, 'Organizer'), this.#name),
      h('div', { class: 'flex items-center gap-3' }, this.#preview, h('div', { class: 'flex col gap-1 grow' }, h('span', { class: 'text-sm text-muted' }, 'Organizer logo (optional)'), pick, this.#remove)),
    );
  }

  read() {
    return { organizer: this.#name.value, organizerLogo: this.#logo };
  }
}
