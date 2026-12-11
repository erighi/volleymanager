import { Component } from '../core/Component.js';
import { h } from '../core/dom.js';
import { BOARD_COLORS, COURT, TacticsBoard } from '../models/TacticsBoard.js';

const NS = 'http://www.w3.org/2000/svg';
const PAD = 10;
const TEAM_FILL = { us: '#2563eb', them: '#ea580c' };

const TOOLS = [
  { id: 'pen', label: 'Pen' },
  { id: 'arrow', label: 'Arrow' },
  { id: 'us', label: 'Our player' },
  { id: 'them', label: 'Their player' },
  { id: 'text', label: 'Text' },
  { id: 'move', label: 'Move' },
  { id: 'erase', label: 'Erase' },
];

function svgEl(name, attrs = {}, ...children) {
  const el = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}

/**
 * A whiteboard with a volleyball court for the coach: draw with a pen, add arrows,
 * place and move player tokens, write labels. Saved on the device with the match.
 */
export class TacticsBoardView extends Component {
  tool = 'pen';
  color = 'black';
  #svg = null;
  #gesture = null;
  #textInput = null;
  #root = null;

  /** `lineup` is { us: [{ label }] x6, them?: } numbers for the "Our lineup" button, or null. */
  constructor(board, { ourLineup = null } = {}) {
    super();
    this.board = board;
    this.ourLineup = ourLineup;
  }

  render() {
    this.#textInput = h('input', { class: 'input', type: 'text', placeholder: 'Text to write (then tap the board)', 'aria-label': 'Board text', maxlength: '40' });
    this.#svg = this.#buildSvg();
    this.#draw();
    const { board } = this;
    const radio = (items, current, onPick, aria) =>
      h(
        'div',
        { class: 'seg seg-wrap', role: 'radiogroup', 'aria-label': aria },
        items.map((item) =>
          h(
            'button',
            {
              type: 'button',
              role: 'radio',
              class: 'seg-item',
              'aria-checked': String(item.id === current),
              onClick: () => onPick(item.id),
            },
            item.label,
          ),
        ),
      );
    this.#root = h(
      'section',
      { class: 'flex col gap-3', 'aria-label': 'Tactical board' },
      radio(TOOLS, this.tool, (id) => ((this.tool = id), this.refresh()), 'Board tool'),
      radio(
        Object.keys(BOARD_COLORS).map((id) => ({ id, label: id[0].toUpperCase() + id.slice(1) })),
        this.color,
        (id) => ((this.color = id), this.refresh()),
        'Board colour',
      ),
      this.tool === 'text' ? this.#textInput : null,
      this.#svg,
      h(
        'div',
        { class: 'flex gap-2 wrap' },
        h('button', { class: 'btn btn-sm', disabled: !board.canUndo, onClick: () => this.#change(() => board.undo()) }, 'Undo'),
        h('button', { class: 'btn btn-sm', disabled: !board.canRedo, onClick: () => this.#change(() => board.redo()) }, 'Redo'),
        h('button', { class: 'btn btn-sm', disabled: board.isEmpty, onClick: () => this.#change(() => board.clear()) }, 'Clear board'),
        this.ourLineup ? h('button', { class: 'btn btn-sm', onClick: () => this.#placeLineup('us') }, 'Our lineup') : null,
        h('button', { class: 'btn btn-sm', onClick: () => this.#placeLineup('them') }, 'Their six'),
        h('button', { class: 'btn btn-sm', onClick: () => this.#download() }, 'Save image'),
      ),
    );
    return this.#root;
  }

  /** The board sits inside the coach screen, so it swaps its own section rather than being mounted. */
  refresh() {
    const old = this.#root;
    const text = this.#textInput?.value ?? '';
    const next = this.render();
    if (this.#textInput) this.#textInput.value = text;
    old?.replaceWith(next);
  }

  #change(fn) {
    fn();
    this.refresh();
  }

  #placeLineup(team) {
    const half = team === 'us' ? 'bottom' : 'top';
    const labels = team === 'us' ? this.ourLineup : ['1', '2', '3', '4', '5', '6'];
    this.board.addMany(
      TacticsBoard.positions(half).map(([x, y], i) => ({ type: 'token', team, label: String(labels[i] ?? i + 1), x, y })),
    );
    this.refresh();
  }

  // ---- drawing ----------------------------------------------------------

  #buildSvg() {
    const svg = svgEl('svg', {
      viewBox: `${-PAD} ${-PAD} ${COURT.width + PAD * 2} ${COURT.length + PAD * 2}`,
      class: 'board-svg',
      role: 'img',
      'aria-label': 'Volleyball court',
    });
    svg.addEventListener('pointerdown', (e) => this.#down(e));
    svg.addEventListener('pointermove', (e) => this.#moved(e));
    svg.addEventListener('pointerup', (e) => this.#up(e));
    svg.addEventListener('pointercancel', (e) => this.#up(e, true));
    return svg;
  }

  #point(event) {
    const svg = this.#svg;
    const pt = svg.createSVGPoint();
    pt.x = event.clientX;
    pt.y = event.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    const clamp = (v, max) => Math.round(Math.min(max + PAD, Math.max(-PAD, v)) * 10) / 10;
    return [clamp(p.x, COURT.width), clamp(p.y, COURT.length)];
  }

  #courtMarkup() {
    const { width: w, length: l, attackLine: a } = COURT;
    const line = { stroke: '#374151', 'stroke-width': 0.8, fill: 'none' };
    return [
      svgEl('rect', { x: -PAD, y: -PAD, width: w + PAD * 2, height: l + PAD * 2, fill: '#ffffff' }),
      svgEl('rect', { x: 0, y: 0, width: w, height: l, fill: '#fde7c8' }),
      svgEl('rect', { x: 0, y: 0, width: w, height: l, ...line }),
      svgEl('line', { x1: 0, y1: l / 2 - a, x2: w, y2: l / 2 - a, ...line }),
      svgEl('line', { x1: 0, y1: l / 2 + a, x2: w, y2: l / 2 + a, ...line }),
      svgEl('line', { x1: -PAD / 2, y1: l / 2, x2: w + PAD / 2, y2: l / 2, stroke: '#111827', 'stroke-width': 2 }),
      svgEl('text', { x: w / 2, y: l / 2 - 3, 'text-anchor': 'middle', 'font-size': 5, fill: '#6b7280' }, 'NET'),
    ];
  }

  #draw() {
    const svg = this.#svg;
    const parts = [...this.#courtMarkup()];
    for (const item of this.board.items) parts.push(this.#itemEl(item));
    if (this.#gesture?.preview) parts.push(this.#itemEl(this.#gesture.preview));
    svg.replaceChildren(...parts);
  }

  #itemEl(item) {
    const color = BOARD_COLORS[item.color] ?? BOARD_COLORS.black;
    const common = { 'data-id': item.id ?? 'preview' };
    if (item.type === 'pen') {
      const d = item.points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
      return svgEl('path', { ...common, d, stroke: color, 'stroke-width': 1.4, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    }
    if (item.type === 'arrow') {
      const [x1, y1] = item.from;
      const [x2, y2] = item.to;
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      const ux = (x2 - x1) / len;
      const uy = (y2 - y1) / len;
      const head = Math.min(6, len / 2);
      const bx = x2 - ux * head;
      const by = y2 - uy * head;
      return svgEl(
        'g',
        common,
        svgEl('line', { x1, y1, x2: bx, y2: by, stroke: color, 'stroke-width': 1.4, 'stroke-linecap': 'round' }),
        svgEl('polygon', { points: `${x2},${y2} ${bx - uy * head * 0.5},${by + ux * head * 0.5} ${bx + uy * head * 0.5},${by - ux * head * 0.5}`, fill: color }),
      );
    }
    if (item.type === 'token') {
      return svgEl(
        'g',
        { ...common, 'data-kind': 'token' },
        svgEl('circle', { cx: item.x, cy: item.y, r: 5.5, fill: TEAM_FILL[item.team] ?? '#6b7280', stroke: '#fff', 'stroke-width': 0.8 }),
        svgEl('text', { x: item.x, y: item.y + 2.2, 'text-anchor': 'middle', 'font-size': 6.5, 'font-weight': 700, fill: '#fff' }, item.label),
      );
    }
    return svgEl('text', { ...common, 'data-kind': 'text', x: item.x, y: item.y, 'font-size': 6, 'font-weight': 600, fill: color }, item.text);
  }

  /** The id of the token or text under an event, or the nearest stroke for the eraser. */
  #hit(event) {
    const el = event.target.closest?.('[data-id]');
    return el && el.dataset.id !== 'preview' ? el.dataset.id : null;
  }

  #down(event) {
    event.preventDefault();
    const { board, tool } = this;
    const at = this.#point(event);
    this.#svg.setPointerCapture?.(event.pointerId);
    if (tool === 'pen') this.#gesture = { kind: 'pen', preview: { type: 'pen', color: this.color, points: [at] } };
    else if (tool === 'arrow') this.#gesture = { kind: 'arrow', from: at, preview: { type: 'arrow', color: this.color, from: at, to: at } };
    else if (tool === 'us' || tool === 'them') {
      board.add({ type: 'token', team: tool, label: String(board.tokenCount(tool) + 1), x: at[0], y: at[1] });
      this.refresh();
    } else if (tool === 'text') {
      const text = this.#textInput?.value.trim();
      if (text) {
        board.add({ type: 'text', color: this.color, text, x: at[0], y: at[1] });
        this.refresh();
      }
    } else if (tool === 'erase') {
      const id = this.#hit(event);
      if (id && board.remove(id)) this.refresh();
    } else if (tool === 'move') {
      const id = this.#hit(event);
      if (id) {
        board.begin();
        this.#gesture = { kind: 'move', id, moved: false };
      }
    }
  }

  #moved(event) {
    const g = this.#gesture;
    if (!g) return;
    const at = this.#point(event);
    if (g.kind === 'pen') g.preview.points.push(at);
    else if (g.kind === 'arrow') g.preview.to = at;
    else if (g.kind === 'move') {
      g.moved = true;
      this.board.move(g.id, at[0], at[1]);
    }
    this.#draw();
  }

  #up(event, cancelled = false) {
    const g = this.#gesture;
    if (!g) return;
    this.#gesture = null;
    if (g.kind === 'move') {
      if (!g.moved || cancelled) this.board.cancelBegin();
    } else if (!cancelled) {
      const p = g.preview;
      const long = g.kind === 'pen' ? p.points.length > 1 : Math.hypot(p.to[0] - p.from[0], p.to[1] - p.from[1]) > 2;
      if (long) this.board.add({ ...p });
    }
    this.refresh();
  }

  // ---- image ------------------------------------------------------------

  /** Save the board as a PNG so it can be shared with the team. */
  #download() {
    const clone = this.#svg.cloneNode(true);
    clone.setAttribute('xmlns', NS);
    const vb = this.#svg.viewBox.baseVal;
    const scale = 4;
    clone.setAttribute('width', vb.width * scale);
    clone.setAttribute('height', vb.height * scale);
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = vb.width * scale;
      canvas.height = vb.height * scale;
      canvas.getContext('2d').drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        const a = h('a', { href: URL.createObjectURL(blob), download: 'tactics-board.png' });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }, 'image/png');
    };
    img.src = url;
  }
}
