// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spaceViews } from './spaceViews.js';

test('a scrum board gives a backlog and active sprints, named when there are several', () => {
  const one = spaceViews('/o/spaces/P', [{ id: 'b1', name: 'Pay', type: 'scrum' }], false, '/o/spaces/P/boards/b1');
  assert.deepEqual(
    one.map((t) => [t.label, t.active]),
    [
      ['Summary', false],
      ['Backlog', false],
      ['Active sprints', true],
      ['List', false],
    ],
  );
  const two = spaceViews(
    '/o/spaces/P',
    [
      { id: 'a', name: 'A', type: 'kanban' },
      { id: 'b', name: 'B', type: 'kanban' },
    ],
    true,
    '/o/spaces/P/docs/x',
  );
  assert.deepEqual(
    two.map((t) => t.label),
    ['Summary', 'A', 'B', 'List', 'Documents'],
  );
  assert.equal(two.at(-1)?.active, true);
});
