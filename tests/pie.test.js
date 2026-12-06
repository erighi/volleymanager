import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PIE_ORDER, wedgeBox } from '../js/components/Pie.js';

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
