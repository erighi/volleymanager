import { Component } from '../core/Component.js';
import { h } from '../core/dom.js';

/**
 * A box to sign in with a finger, pen or mouse. `onSave(dataUrl)` gets the drawing as a small PNG
 * (dark ink on a transparent background, so it prints on the scoresheet).
 */
export class SignaturePad extends Component {
  constructor({ label, onSave }) {
    super();
    this.label = label;
    this.onSave = onSave;
  }

  render() {
    let drawn = false;
    let last = null;
    const canvas = h('canvas', { class: 'signature-canvas', width: 400, height: 130, 'aria-label': `${this.label} signature` });
    const ctx = canvas.getContext('2d');
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#000';
    const save = h('button', { class: 'btn btn-primary btn-sm', type: 'button', disabled: true, onClick: () => this.onSave(canvas.toDataURL('image/png')) }, 'Save signature');
    const at = (e) => {
      const r = canvas.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * canvas.width, ((e.clientY - r.top) / r.height) * canvas.height];
    };
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture?.(e.pointerId);
      last = at(e);
      ctx.beginPath();
      ctx.arc(last[0], last[1], 1.5, 0, Math.PI * 2);
      ctx.fill();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!last) return;
      const next = at(e);
      ctx.beginPath();
      ctx.moveTo(last[0], last[1]);
      ctx.lineTo(next[0], next[1]);
      ctx.stroke();
      last = next;
      drawn = true;
      save.disabled = false;
    });
    const stop = () => (last = null);
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    const clear = h('button', {
      class: 'btn btn-sm',
      type: 'button',
      onClick: () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        drawn = false;
        save.disabled = true;
      },
    }, 'Clear');
    return h('div', { class: 'flex col gap-2' }, canvas, h('div', { class: 'flex gap-2' }, clear, save));
  }
}
