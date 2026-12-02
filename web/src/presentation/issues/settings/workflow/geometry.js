// @ts-check
// The shapes of the workflow diagram: where a transition's curve leaves and
// enters its two statuses. Pure, so it can be tested without a page.
import { statusBox } from '@/domain/issues/workflowDiagram.js';

/** @typedef {{ x: number, y: number }} Point */
/** @typedef {'top' | 'right' | 'bottom' | 'left'} Side */
/** @typedef {{ x: number, y: number, side: Side }} Anchor */

/** Room between lines joining the same statuses. */
export const laneGap = 28;
/** How far apart the labels of side-by-side lines sit along the line. */
const labelGap = 34;

/** @param {Point} p */
const boxAt = (p) => ({ x: p.x, y: p.y, w: statusBox.width, h: statusBox.height });
/** @param {ReturnType<typeof boxAt>} b */
const centre = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/**
 * The middle of the side of the box at `at` facing the box at `other`, moved
 * along that side by `shift`.
 * @param {Point} at
 * @param {Point} other
 * @param {number} shift
 * @returns {Anchor}
 */
export function anchor(at, other, shift) {
  const b = boxAt(at);
  const c = centre(b);
  const o = centre(boxAt(other));
  const dx = o.x - c.x;
  const dy = o.y - c.y;
  if (Math.abs(dx) * b.h > Math.abs(dy) * b.w) {
    const right = dx > 0;
    return { x: right ? b.x + b.w : b.x, y: c.y + shift, side: right ? 'right' : 'left' };
  }
  const below = dy > 0;
  return { x: c.x + shift, y: below ? b.y + b.h : b.y, side: below ? 'bottom' : 'top' };
}

/** @param {number} distance @param {number} curvature */
const offset = (distance, curvature) => (distance >= 0 ? 0.5 * distance : curvature * 25 * Math.sqrt(-distance));

/**
 * @param {Anchor} a
 * @param {Point} toward
 * @param {number} curvature
 * @returns {Point}
 */
function control(a, toward, curvature) {
  switch (a.side) {
    case 'left':
      return { x: a.x - offset(a.x - toward.x, curvature), y: a.y };
    case 'right':
      return { x: a.x + offset(toward.x - a.x, curvature), y: a.y };
    case 'top':
      return { x: a.x, y: a.y - offset(a.y - toward.y, curvature) };
    default:
      return { x: a.x, y: a.y + offset(toward.y - a.y, curvature) };
  }
}

/**
 * The curve of one line between two statuses, with where to put its label
 * and the arrowhead.
 * @param {Point} source where the source status sits
 * @param {Point} target
 * @param {number} lane from DiagramLine, counted from the middle
 * @param {boolean} reversed whether the line runs against the id order of its statuses
 */
export function lineGeometry(source, target, lane, reversed) {
  // Lanes are measured along the pair in id order, so lines in opposite
  // directions land on opposite sides.
  const shift = lane * laneGap * (reversed ? -1 : 1);
  const from = anchor(source, target, shift);
  const to = anchor(target, source, shift);
  const c1 = control(from, to, 0.3);
  const c2 = control(to, from, 0.3);
  const path = `M${from.x},${from.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${to.x},${to.y}`;
  const along = lane * labelGap;
  const vertical = to.side === 'top' || to.side === 'bottom';
  return {
    path,
    label: {
      x: (from.x + 3 * c1.x + 3 * c2.x + to.x) / 8 + (vertical ? 0 : along),
      y: (from.y + 3 * c1.y + 3 * c2.y + to.y) / 8 + (vertical ? along : 0),
    },
    end: to,
  };
}

/** An arrowhead's transform: pointing into the side it ends on. @param {Anchor} end */
export const arrowTransform = ({ x, y, side }) =>
  `translate(${x} ${y}) rotate(${{ top: 90, right: 180, bottom: 270, left: 0 }[side]}) translate(-1 0)`;

/**
 * The box around positions, with room for the chips above statuses.
 * @param {Point[]} points
 */
export function boundsOf(points) {
  if (!points.length) return { x: 0, y: 0, w: statusBox.width, h: statusBox.height };
  const x = Math.min(...points.map((p) => p.x));
  const y = Math.min(...points.map((p) => p.y)) - 40;
  const right = Math.max(...points.map((p) => p.x)) + statusBox.width;
  const bottom = Math.max(...points.map((p) => p.y)) + statusBox.height;
  return { x, y, w: right - x, h: bottom - y };
}

/**
 * The pan and zoom that frame a box in a viewport.
 * @param {{ x: number, y: number, w: number, h: number }} box
 * @param {{ w: number, h: number }} size
 * @param {number} [maxZoom]
 */
export function frame(box, size, maxZoom = 1.1) {
  const k = Math.max(0.25, Math.min(maxZoom, (size.w * 0.8) / box.w, (size.h * 0.8) / box.h));
  return { k, x: size.w / 2 - (box.x + box.w / 2) * k, y: size.h / 2 - (box.y + box.h / 2) * k };
}
