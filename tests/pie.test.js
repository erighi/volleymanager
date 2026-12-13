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

test('the replaced player\'s number has a corner of its own in every slice: the lower end, inside the wedge', () => {
  const inside = (polygon, [x, y]) => {
    let hit = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
      const [xi, yi] = polygon[i];
      const [xj, yj] = polygon[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  for (const position of [1, 2, 3, 4, 5, 6]) {
    const { clip, corner, label } = wedgeBox(position);
    const polygon = clip.slice(8, -1).split(', ').map((p) => p.split(' ').map((v) => Number.parseFloat(v)));
    const at = (style) => Object.fromEntries(style.split(';').map((d) => d.split(':'))) ;
    const c = at(corner);
    assert.equal(inside(polygon, [Number.parseFloat(c.left), Number.parseFloat(c.top)]), true, `position ${position}: the corner is inside its slice`);
    assert.notEqual(corner, label, `position ${position}: not on top of the shirt number`);
  }
  // slice 2 (front right): the corner is toward the bottom of its box and at the outer end, below the shirt number
  const two = wedgeBox(2);
  const top = (s) => Number.parseFloat(s.match(/top:([\d.]+)%/)[1]);
  assert.ok(top(two.corner) > top(two.label), 'below the shirt number');
});
