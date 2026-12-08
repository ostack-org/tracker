import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runningSprintBoards, sprintDays, sprintPeriod, toDay } from './sprint.js';

const now = new Date(2026, 11, 7, 15, 30);
const at = (y, m, d) => new Date(y, m - 1, d).toISOString();
const sprint = (extra = {}) => ({ id: 's', start_at: null, end_at: null, ...extra });

test('a day is the local calendar date', () => {
  assert.equal(toDay(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('a new sprint runs two weeks from today when nothing is planned', () => {
  assert.deepEqual(sprintDays(null, [], now), { start: '2026-12-07', end: '2026-12-21' });
});

test('a new sprint starts where the last planned one ends', () => {
  const planned = [sprint({ end_at: at(2026, 12, 14) }), sprint({ end_at: at(2026, 12, 28) }), sprint()];
  assert.deepEqual(sprintDays(null, planned, now), { start: '2026-12-28', end: '2027-01-11' });
});

test('a sprint that ended in the past does not pull a new one back', () => {
  assert.deepEqual(sprintDays(null, [sprint({ end_at: at(2026, 11, 1) })], now).start, '2026-12-07');
});

test('a sprint keeps its own dates', () => {
  const s = sprint({ start_at: at(2027, 1, 4), end_at: at(2027, 1, 15) });
  assert.deepEqual(sprintDays(s, [], now), { start: '2027-01-04', end: '2027-01-15' });
  assert.deepEqual(sprintDays(sprint({ start_at: at(2027, 1, 4) }), [], now), { start: '2027-01-04', end: '2027-01-18' });
});

test('a period starts and ends at local midnight and must move forward', () => {
  assert.deepEqual(sprintPeriod('2026-12-07', '2026-12-21'), { start_at: at(2026, 12, 7), end_at: at(2026, 12, 21) });
  assert.throws(() => sprintPeriod('2026-12-07', '2026-12-07'), /after the start/);
  assert.throws(() => sprintPeriod('', '2026-12-07'), /Pick a start/);
});

test('a space offers sprint shortcuts for its boards with a sprint running', () => {
  const boards = [
    { id: 'a', space: 'PAY', active_sprint: { id: 's1', name: 'PAY Sprint 1' } },
    { id: 'b', space: 'PAY', active_sprint: null },
    { id: 'c', space: 'WEB', active_sprint: { id: 's2', name: 'WEB Sprint 4' } },
  ];
  assert.deepEqual(runningSprintBoards(boards, 'PAY').map((b) => b.id), ['a']);
});
