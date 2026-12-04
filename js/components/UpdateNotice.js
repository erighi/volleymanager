import { Component } from '../core/Component.js';
import { cx, h } from '../core/dom.js';

/** Plain-language status of the version check, used in Settings. */
export function describeUpdate({ status, available, active, lastCheck }) {
  const time = lastCheck?.at?.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  switch (status) {
    case 'checking':
      return 'Checking for updates…';
    case 'available':
      return `Version ${available} is downloaded and ready to install.`;
    case 'reload':
      return `Version ${active} is installed. Reload to start using it.`;
    case 'unsupported':
      return 'This browser cannot update the app offline copy.';
    case 'error':
      return 'The offline copy could not be started, so updates cannot be checked.';
    default:
      return lastCheck?.result === 'offline'
        ? 'No connection, so I could not check. This is the newest version this device has.'
        : lastCheck
          ? `You are running the latest version (checked ${time}).`
          : 'You are running the latest version this device has.';
  }
}

/**
 * Banner shown above every screen when something needs attention:
 *  - a newer version is ready (or installed and waiting for a reload)
 *  - this device's saved data was written by a newer version than the one running
 * Updating reloads the app; matches are saved after every action, so nothing is lost.
 */
export class UpdateNotice extends Component {
  constructor({ updater, dataVersion, dismissed = new Set(), onDismiss = () => {} }) {
    super();
    Object.assign(this, { updater, dataVersion, dismissed, onDismiss });
  }

  render() {
    const { status, available, running } = this.updater.state;
    const notices = [];

    if (this.dataVersion.isNewerThanApp) {
      notices.push(
        this.#notice({
          id: `data:${this.dataVersion.previous}`,
          danger: true,
          title: `This device holds data from version ${this.dataVersion.previous}, newer than this app (${running}).`,
          detail: 'An older app may misread it. Update the app before scoring or editing.',
        }),
      );
    }
    if (status === 'available' || status === 'reload') {
      notices.push(
        this.#notice({
          id: `update:${available}`,
          title: `Version ${available} is ready (you are on ${running}).`,
          detail: 'Updating reloads the app. Your matches are saved after every action.',
          action: { label: status === 'reload' ? 'Reload' : 'Update', run: () => this.updater.apply() },
        }),
      );
    }
    return h('div', { class: 'flex col', 'aria-label': 'App notices' }, ...notices.filter(Boolean));
  }

  #notice({ id, title, detail, action = null, danger = false }) {
    if (this.dismissed.has(id)) return null;
    return h(
      'section',
      { class: cx('notice flex items-center gap-3', danger && 'notice-danger'), role: 'status' },
      h('div', { class: 'flex col gap-1 grow' }, h('span', { class: 'text-sm bold' }, title), h('span', { class: 'text-xs text-muted' }, detail)),
      action ? h('button', { class: 'btn btn-primary btn-sm', onClick: action.run }, action.label) : null,
      h('button', { class: 'btn btn-ghost btn-sm', 'aria-label': 'Dismiss', onClick: () => this.onDismiss(id) }, '✕'),
    );
  }
}
