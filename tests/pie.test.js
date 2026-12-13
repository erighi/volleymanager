import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MARK_OFFSET, PIE_ORDER, wedgeBox } from '../js/components/Pie.js';

const numbers = (text) => [...text.matchAll(/-?[\d.]+/g)].map((m) => Number(m[0]));

test('the pie runs clockwise from the top left: front row 4-3-2, then 1-6-5', () => {
  assert.deepEqual([...PIE_ORDER], [4, 3, 2, 1, 6, 5]);
});

test('every slice stays inside the circle and its box centre is inside its own wedge (so it can be tapped)', () => {
  for (const position of PIE_ORDER) {
    const { box, clip } = wedgeBox(position);
    const [left, top, width, height] = numbers(box);
    assert.ok(left >= 0 && top >= 0 && left + width <= 100 && top + height <= 100, `slice ${position} fits in the pie`);
    const points = [];
    const flat = numbers(clip);
    for (let i = 0; i < flat.length; i += 2) points.push([flat[i], flat[i + 1]]);
    // ray casting: is the box centre (50%, 50% of the box) inside the polygon?
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i];
      const [xj, yj] = points[j];
      if (yi > 50 !== yj > 50 && 50 < ((xj - xi) * (50 - yi)) / (yj - yi) + xi) inside = !inside;
    }
    assert.ok(inside, `slice ${position}: box centre inside the wedge`);
  }
});

test('the replaced number and the padlock have the same place relative to the shirt number in every slice, and stay inside it', () => {
  const inside = (polygon, [x, y]) => {
    let hit = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
      const [xi, yi] = polygon[i];
      const [xj, yj] = polygon[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  const pct = (style, name) => Number.parseFloat(style.match(new RegExp(`${name}:(-?[\\d.]+)%`))[1]);
  for (const position of [1, 2, 3, 4, 5, 6]) {
    const { box, clip, label, corner, lock } = wedgeBox(position);
    const polygon = clip.slice(8, -1).split(', ').map((p) => p.split(' ').map((v) => Number.parseFloat(v)));
    const toPie = (style) => [pct(box, 'left') + (pct(style, 'left') / 100) * pct(box, 'width'), pct(box, 'top') + (pct(style, 'top') / 100) * pct(box, 'height')];
    const [lx, ly] = toPie(label);
    const [cx, cy] = toPie(corner);
    const [kx, ky] = toPie(lock);
    assert.ok(Math.abs(cx - lx - MARK_OFFSET.dx) < 0.05 && Math.abs(cy - ly - MARK_OFFSET.dy) < 0.05, `position ${position}: the replaced number is bottom right of the shirt number`);
    assert.ok(Math.abs(lx - kx - MARK_OFFSET.dx) < 0.05 && Math.abs(ky - ly - MARK_OFFSET.dy) < 0.05, `position ${position}: the padlock is bottom left of it`);
    for (const style of [corner, lock]) assert.equal(inside(polygon, [pct(style, 'left'), pct(style, 'top')]), true, `position ${position}: inside its slice`);
  }
});
