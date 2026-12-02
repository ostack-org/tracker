import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatDay, parseDay } from './calendar.js';
import { healthOf, percent, searchProjects, toggled } from './plan.js';
import { barDays, dragDates, timelineRows } from './timelineRows.js';
import { timelineHeadings, timelineRange } from './timelineScale.js';

const project = (id, extra = {}) => ({ id, name: id, summary: null, status: 'planned', start_date: null, target_date: null, milestones: [], ...extra });

test('days round-trip through their UTC number', () => {
  assert.equal(formatDay(parseDay('2026-03-09')), '2026-03-09');
  assert.equal(parseDay(''), null);
});

test('progress is a rounded share of done work', () => {
  assert.equal(percent({ total: 3, started: 0, done: 1 }), 33);
  assert.equal(percent({ total: 0, started: 0, done: 0 }), 0);
  assert.equal(healthOf('at_risk')?.label, 'At risk');
  assert.deepEqual(toggled(['a'], 'b'), ['a', 'b']);
  assert.deepEqual(toggled(['a', 'b'], 'a'), ['b']);
});

test('the open filter hides finished projects, and a query matches name or summary', () => {
  const list = [project('A', { status: 'completed' }), project('B', { summary: 'Payments' }), project('C')];
  assert.deepEqual(searchProjects(list, 'active', '').map((p) => p.id), ['B', 'C']);
  assert.deepEqual(searchProjects(list, 'completed', '').map((p) => p.id), ['A']);
  assert.deepEqual(searchProjects(list, 'all', 'pay').map((p) => p.id), ['B']);
});

test('an open project shows its items nested under their parents', () => {
  const item = (id, parent_id) => ({ id, key: id, parent_id });
  const rows = timelineRows([project('P')], { P: [item('E', null), item('S', 'E'), item('T', null)] }, { P: true, E: true }, {});
  assert.deepEqual(rows.map((r) => [r.id, r.depth]), [['P', 0], ['E', 1], ['S', 2], ['T', 1]]);
  assert.equal(timelineRows([project('P')], {}, { P: true }, {})[0].loading, true);
});

test('pending dates replace the project\'s while it saves', () => {
  const rows = timelineRows([project('P', { start_date: '2026-01-01' })], {}, {}, { P: { start: 5, end: 9 } });
  assert.deepEqual([rows[0].start, rows[0].end], [5, 9]);
});

test('dragging an edge never crosses the other edge', () => {
  assert.deepEqual(dragDates({ start: 10, end: 20 }, 'move', 3), { start: 13, end: 23 });
  assert.deepEqual(dragDates({ start: 10, end: 20 }, 'start', 50), { start: 20, end: 20 });
  assert.deepEqual(dragDates({ start: 10, end: 20 }, 'end', -50), { start: 10, end: 10 });
  assert.deepEqual(barDays({ start: null, end: 7 }), { start: 7, end: 7 });
});

test('the range covers today and every date, and headings tile it', () => {
  const today = parseDay('2026-06-15');
  const range = timelineRange('months', today, [project('P', { start_date: '2025-01-10' })]);
  assert.ok(range.start <= parseDay('2025-01-10'));
  assert.ok(range.start + range.days > today + 120);
  const { top } = timelineHeadings('months', range);
  assert.equal(top[0].left, 0);
  assert.ok(Math.abs(top.reduce((w, h) => w + h.width, 0) - range.days * 8) < 1);
});
