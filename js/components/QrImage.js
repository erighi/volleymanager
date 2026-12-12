import { Component } from '../core/Component.js';

const NS = 'http://www.w3.org/2000/svg';

/** A QR matrix as an SVG on a white patch with the quiet zone (readable in dark mode and in print). */
export class QrImage extends Component {
  constructor(matrix, label, { class: cls = '' } = {}) {
    super();
    this.cls = cls;
    this.matrix = matrix;
    this.label = label;
  }

  render() {
    const n = this.matrix.length;
    const quiet = 4;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${n + quiet * 2} ${n + quiet * 2}`);
    svg.setAttribute('class', this.cls);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', this.label);
    svg.setAttribute('shape-rendering', 'crispEdges');
    const back = document.createElementNS(NS, 'rect');
    back.setAttribute('width', n + quiet * 2);
    back.setAttribute('height', n + quiet * 2);
    back.setAttribute('fill', '#fff');
    svg.append(back);
    const path = document.createElementNS(NS, 'path');
    let d = '';
    this.matrix.forEach((row, r) =>
      row.forEach((dark, c) => {
        if (dark) d += `M${c + quiet} ${r + quiet}h1v1h-1z`;
      }),
    );
    path.setAttribute('d', d);
    path.setAttribute('fill', '#000');
    svg.append(path);
    return svg;
  }
}
