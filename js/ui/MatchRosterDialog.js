import { h } from '../core/dom.js';
import { SignaturePad } from '../components/SignaturePad.js';
import { Modal } from './Modal.js';

/**
 * A team's roster in a dialog (the scorer's roster editor). **Save roster** calls `save(entries)`, which
 * checks and stores it and returns whether it worked; then the signature box appears so the coach or
 * captain signs what they handed in (`onSign(png)`). "Sign later" closes the dialog without signing.
 */
export function openMatchRosterDialog({ title, roster, save, onSign }) {
  const body = h('div', { class: 'flex col gap-3' });
  let close = () => {};
  const showRoster = () => {
    body.replaceChildren(roster.render(), h('button', { class: 'btn btn-primary btn-lg', type: 'button', onClick: saveRoster }, 'Save roster'));
  };
  const saveRoster = () => {
    if (!save(roster.entries())) return;
    body.replaceChildren(
      h('p', { class: 'text-sm' }, `Roster saved (${roster.summary()}). The coach or captain signs to hand it in.`),
      new SignaturePad({ label: title, onSave: (png) => (onSign(png), close()) }).render(),
      h('button', { class: 'btn', type: 'button', onClick: showRoster }, 'Back to the roster'),
      h('button', { class: 'btn', type: 'button', onClick: () => close() }, 'Sign later'),
    );
  };
  showRoster();
  close = Modal.open(title, body);
  return close;
}
