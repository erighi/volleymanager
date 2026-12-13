import { cx, h } from '../core/dom.js';

/**
 * A team's six positions as a pie of six slices, as seen from above the court: the net is at the
 * top, so the front row (4, 3, 2) is the upper half and the back row (5, 6, 1) the lower half.
 * Clockwise from the top left that is 4, 3, 2, 1, 6, 5, which is also the way a team rotates.
 */
export const PIE_ORDER = Object.freeze([4, 3, 2, 1, 6, 5]);

/** Direction of each slice's middle, in degrees (0 = right, clockwise, because y points down). */
const CENTER_ANGLE = Object.freeze({ 3: -90, 2: -30, 1: 30, 6: 90, 5: 150, 4: 210 });

const point = (angle, radius) => {
  const rad = (angle * Math.PI) / 180;
  return [50 + radius * Math.cos(rad), 50 + radius * Math.sin(rad)];
};

/** The outline of one slice in percent of the pie: an apex near the middle and an arc along the rim, with a thin gap between slices. */
function outline(position) {
  const mid = CENTER_ANGLE[position];
  const arc = [];
  for (let i = 0; i <= 8; i += 1) arc.push(point(mid - 28.5 + (57 * i) / 8, 48.5));
  return [point(mid, 1.8), ...arc];
}

/**
 * The two small markers of a player sit at the same place relative to the shirt number in every slice, so they do not jump
 * around when the team rotates: the number of the replaced player at the bottom right, the padlock at the bottom left
 * (pie units, 100 = the pie's width). The offsets keep both inside every slice.
 */
export const MARK_OFFSET = Object.freeze({ dx: 9, dy: 9.5 });

/**
 * Where a slice sits: its bounding box in percent of the pie (so the button is only as big as the
 * slice, not the whole circle), the clip-path that cuts it to the wedge inside that box, and where
 * its label goes inside the box.
 */
export function wedgeBox(position) {
  const points = outline(position);
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top];
  const inside = ([x, y]) => `${(((x - left) / width) * 100).toFixed(2)}% ${(((y - top) / height) * 100).toFixed(2)}%`;
  const [lx, ly] = point(CENTER_ANGLE[position], 31);
  const [px, py] = point(CENTER_ANGLE[position], 13); // the position number sits toward the middle of the pie
  const corner = [lx + MARK_OFFSET.dx, ly + MARK_OFFSET.dy];
  const lock = [lx - MARK_OFFSET.dx, ly + MARK_OFFSET.dy];
  const inBox = ([x, y]) => `left:${(((x - left) / width) * 100).toFixed(2)}%;top:${(((y - top) / height) * 100).toFixed(2)}%`;
  return {
    pos: inBox([px, py]),
    box: `left:${left.toFixed(2)}%;top:${top.toFixed(2)}%;width:${width.toFixed(2)}%;height:${height.toFixed(2)}%`,
    clip: `polygon(${points.map(inside).join(', ')})`,
    label: inBox([lx, ly]),
    corner: inBox(corner),
    lock: inBox(lock),
  };
}

/**
 * `slices`: [{ position, interactive, className, attrs, onClick, number, sub, extras, corner, lock }] in any order.
 * `number` is the shirt number, centred in the slice; `sub` (name, marks) sits under it; `extras` are the
 * small markers in its corners; `corner` (the replaced player's number) and `lock` (the padlock) are single nodes at fixed places below the shirt number: bottom right and bottom left, the same in every slice. The position (1 to 6) is added here, toward the middle of the pie.
 * An interactive slice is a button (tap to select / substitute); otherwise a plain div.
 */
export function pie(slices, attrs = {}) {
  const ordered = PIE_ORDER.map((position) => slices.find((s) => s.position === position)).filter(Boolean);
  return h(
    'div',
    { class: 'pie', ...attrs },
    ...ordered.map((slice) => {
      const { box, clip, label, pos, corner, lock } = wedgeBox(slice.position);
      const props = {
        class: cx('slot', slice.className),
        style: `${box};clip-path:${clip}`,
        ...slice.attrs,
        ...(slice.interactive ? { type: 'button', onClick: slice.onClick } : {}),
      };
      return h(
        slice.interactive ? 'button' : 'div',
        props,
        h('span', { class: 'slot-pos', style: pos }, String(slice.position)),
        slice.corner ? h('span', { class: 'slot-corner', style: corner }, slice.corner) : null,
        slice.lock ? h('span', { class: 'slot-lock', style: lock }, slice.lock) : null,
        h(
          'span',
          { class: 'pie-label', style: label },
          slice.number,
          slice.sub?.some(Boolean) ? h('span', { class: 'pie-sub' }, ...slice.sub) : null,
          ...(slice.extras ?? []),
        ),
      );
    }),
  );
}
