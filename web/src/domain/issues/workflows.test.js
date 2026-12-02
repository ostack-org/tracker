import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blankDraft, plain, removeStatus, unreachable } from './workflows.js';
import { connect, disconnect, freeName, openInto, setOpenFromAny } from './workflowDiagram.js';
import { customScaleError, optionsForScale, scaleOf, scales } from './scales.js';

const draft = () => ({
  name: 'Flow',
  statuses: ['a', 'b', 'c'],
  initial_status: 'a',
  transitions: [],
  layout: {},
});

test('a blank workflow opens every status from any other', () => {
  const d = blankDraft([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]);
  assert.equal(d.initial_status, 'a');
  assert.deepEqual(unreachable(d), []);
});

test('statuses nothing leads to are unreachable', () => {
  const d = draft();
  connect(d, 'a', 'b', 'To B');
  assert.deepEqual(unreachable(d), ['c']);
  connect(d, 'b', 'c', 'To C');
  assert.deepEqual(unreachable(d), []);
});

test('connecting twice finds the same move', () => {
  const d = draft();
  const first = connect(d, 'a', 'b', 'To B');
  assert.equal(connect(d, 'a', 'b', 'To B'), first);
  assert.equal(d.transitions.length, 1);
});

test('names of moves out of one status stay unique', () => {
  const d = draft();
  connect(d, 'a', 'b', 'Go');
  assert.equal(freeName(d, 'Go', ['a']), 'Go 2');
});

test('removing a status drops what needs it, not what merely leaves it', () => {
  const d = draft();
  connect(d, 'a', 'b', 'To B');
  connect(d, 'b', 'c', 'To C');
  d.layout.b = { x: 1, y: 2 };
  removeStatus(d, 'b');
  assert.deepEqual(d.statuses, ['a', 'c']);
  assert.equal(d.transitions.length, 0);
  assert.equal('b' in d.layout, false);
});

test('removing the initial status moves the start', () => {
  const d = draft();
  removeStatus(d, 'a');
  assert.equal(d.initial_status, 'b');
});

test('taking the last source off a move removes it instead of opening it to all', () => {
  const d = draft();
  connect(d, 'a', 'b', 'To B');
  assert.equal(disconnect(d, 0, 'a'), true);
  assert.equal(d.transitions.length, 0);
});

test('open-from-any toggles on and off', () => {
  const d = draft();
  setOpenFromAny(d, 'c', 'Anything to C', true);
  assert.deepEqual(openInto(d, 'c'), [0]);
  setOpenFromAny(d, 'c', 'Anything to C', true);
  assert.equal(d.transitions.length, 1);
  setOpenFromAny(d, 'c', 'Anything to C', false);
  assert.equal(d.transitions.length, 0);
});

test('plain copies deeply', () => {
  const d = draft();
  const copy = plain(d);
  copy.statuses.push('z');
  assert.equal(d.statuses.length, 3);
});

test('scales are recognised by their steps', () => {
  assert.equal(scaleOf([]), 'free');
  for (const s of scales) assert.equal(scaleOf(optionsForScale(s.key, [])), s.key);
  assert.equal(scaleOf([{ id: '', name: '1', value: 7 }]), 'custom');
});

test('a custom scale needs labelled, distinct numbers', () => {
  assert.match(customScaleError([]), /at least one/);
  assert.match(customScaleError([{ id: '', name: '', value: 1 }]), /label and a number/);
  assert.match(customScaleError([{ id: '', name: 'a', value: 1 }, { id: '', name: 'b', value: 1 }]), /same number/);
  assert.equal(customScaleError([{ id: '', name: 'a', value: 1 }, { id: '', name: 'b', value: 2 }]), '');
});
