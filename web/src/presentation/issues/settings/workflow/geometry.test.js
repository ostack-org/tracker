import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anchor, boundsOf, frame, lineGeometry } from './geometry.js';

test('a line leaves on the side facing the other status', () => {
  assert.equal(anchor({ x: 0, y: 0 }, { x: 400, y: 0 }, 0).side, 'right');
  assert.equal(anchor({ x: 0, y: 0 }, { x: -400, y: 0 }, 0).side, 'left');
  assert.equal(anchor({ x: 0, y: 0 }, { x: 0, y: 300 }, 0).side, 'bottom');
  assert.equal(anchor({ x: 0, y: 0 }, { x: 0, y: -300 }, 0).side, 'top');
});

test('lanes move lines apart, and opposite directions to opposite sides', () => {
  const a = lineGeometry({ x: 0, y: 0 }, { x: 400, y: 0 }, 1, false);
  const b = lineGeometry({ x: 400, y: 0 }, { x: 0, y: 0 }, 1, true);
  assert.notEqual(a.path, b.path);
  assert.ok(a.end.side === 'left' && b.end.side === 'right');
});

test('a curve starts and ends at its anchors', () => {
  const g = lineGeometry({ x: 0, y: 0 }, { x: 0, y: 300 }, 0, false);
  assert.match(g.path, /^M84,40 C/);
  assert.ok(g.path.endsWith('84,300'));
  assert.equal(Math.round(g.label.x), 84);
});

test('frame fits a box inside the viewport', () => {
  const box = boundsOf([{ x: 0, y: 0 }, { x: 600, y: 300 }]);
  const v = frame(box, { w: 1000, h: 600 });
  assert.ok(v.k <= 1.1 && v.k >= 0.25);
  const left = box.x * v.k + v.x;
  const right = (box.x + box.w) * v.k + v.x;
  assert.ok(left >= 0 && right <= 1000);
});
