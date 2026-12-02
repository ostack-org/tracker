import assert from 'node:assert/strict';
import { test } from 'node:test';
import { moveInBacklog, neighbours, place, staysPut } from './placement.js';
import { assigneeLanes, groupColumns, overLimit } from './columns.js';
import { hiddenReason } from './visibility.js';
import { mapStatus, reorder, swap } from './settingsDraft.js';

const card = (key, extra = {}) => ({ key, column_id: 'c1', hierarchy_level: 0, ...extra });

test('a dropped card has the card at its index as its next neighbour, else the one before', () => {
  const cards = [card('A'), card('B')];
  assert.deepEqual(neighbours(cards, 0), { before: 'A' });
  assert.deepEqual(neighbours(cards, 2), { after: 'B' });
  assert.deepEqual(neighbours([], 0), {});
  assert.equal(staysPut(cards, 'B', 1), true);
});

test('placing puts the card next to its neighbour', () => {
  const cards = [card('A'), card('B'), card('C')];
  assert.deepEqual(place(cards, card('C'), { before: 'A' }).map((c) => c.key), ['C', 'A', 'B']);
  assert.deepEqual(place(cards, card('A'), { after: 'B' }).map((c) => c.key), ['B', 'A', 'C']);
  assert.deepEqual(place(cards, card('A'), {}).map((c) => c.key), ['B', 'C', 'A']);
});

test('moving in the backlog takes the card out of its list and into the target', () => {
  const old = { truncated: false, backlog: [card('A')], sprints: [{ sprint: { id: 's1' }, cards: [card('B')] }] };
  const next = moveInBacklog(old, 'A', 's1', { before: 'B' });
  assert.deepEqual(next.backlog, []);
  assert.deepEqual(next.sprints[0].cards.map((c) => c.key), ['A', 'B']);
});

test('sub-tasks group under their parent when asked', () => {
  const parent = { key: 'P-1', title: 'Parent' };
  const cols = [{ id: 'c1', name: '', statuses: [], wip_min: null, wip_max: null }];
  const sub = card('S-1', { hierarchy_level: -1, parent });
  const out = groupColumns(cols, [card('A'), sub], [card('A'), sub, card('P-1', { type: 'Story' })], true);
  assert.equal(out.c1.loose.length, 1);
  assert.equal(out.c1.groups[0].parent.key, 'P-1');
  assert.deepEqual(out.c1.flat.map((c) => c.key), ['A', 'S-1']);
  assert.equal(groupColumns(cols, [sub], [sub], false).c1.loose.length, 1);
});

test('lanes sort by name with the unassigned last', () => {
  const lanes = assigneeLanes([
    card('A', { assignee: null }),
    card('B', { assignee: { id: '2', display_name: 'Zed' } }),
    card('C', { assignee: { id: '1', display_name: 'Ann' } }),
  ]);
  assert.deepEqual(lanes.map((l) => l.id), ['1', '2', 'none']);
});

test('a column is over its limit only when it has one', () => {
  assert.equal(overLimit({ wip_max: 3 }, 4), true);
  assert.equal(overLimit({ wip_max: 3 }, 3), false);
  assert.equal(overLimit({ wip_max: null }, 99), false);
});

test('a board says why it would hide a new item', () => {
  const board = { type: 'kanban', criteria: { types: ['Bug'] } };
  const item = { title: 'x', type: 'Task', priority: 'Low', labels: '', assignee: null, level: 0 };
  assert.match(hiddenReason(board, item, undefined), /only shows: Bug/);
  assert.equal(hiddenReason({ type: 'kanban', criteria: {} }, item, undefined), '');
  assert.match(hiddenReason({ type: 'kanban', criteria: {} }, { ...item, level: 1 }, undefined), /don't appear/);
});

test('a status belongs to one column draft', () => {
  const a = { statuses: ['x', 'y'] };
  const b = { statuses: [] };
  mapStatus([a, b], b, 'x');
  assert.deepEqual(a.statuses, ['y']);
  assert.deepEqual(b.statuses, ['x']);
  const list = [1, 2, 3];
  swap(list, 0, 2);
  reorder(list, 0, 2);
  assert.deepEqual(list, [2, 1, 3]);
});
