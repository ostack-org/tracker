import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accepts, between, documentDrop, groupDrop, matchTitle } from './ordering.js';

const doc = (id, group_id, position) => ({ id, group_id, position, title: id, updated_at: '', updated_by: null });

test('a position goes between its neighbours, or past an end', () => {
  assert.equal(between(), 1024);
  assert.equal(between(undefined, 100), -924);
  assert.equal(between(100, undefined), 1124);
  assert.equal(between(100, 200), 150);
});

test('dropping a document before another takes the midpoint', () => {
  const docs = [doc('a', null, 1000), doc('b', null, 2000), doc('c', null, 3000)];
  assert.deepEqual(documentDrop(docs, 'c', 'doc:b'), { group_id: null, position: 1500 });
  assert.equal(documentDrop(docs, 'b', 'doc:b'), null);
});

test('dropping at the end of a group goes after its last document', () => {
  const docs = [doc('a', 'g', 1000), doc('b', 'g', 2000), doc('c', null, 500)];
  assert.deepEqual(documentDrop(docs, 'c', 'end:g'), { group_id: 'g', position: 3024 });
  assert.deepEqual(documentDrop(docs, 'a', 'end:none'), { group_id: null, position: 1524 });
});

test('groups reorder before the group dropped on, or at the end', () => {
  const groups = [{ id: 'x', name: '', position: 1000 }, { id: 'y', name: '', position: 2000 }, { id: 'z', name: '', position: 3000 }];
  assert.equal(groupDrop(groups, 'z', 'group:y'), 1500);
  assert.equal(groupDrop(groups, 'x', 'group:end'), 4024);
  assert.equal(groupDrop(groups, 'x', 'group:x'), null);
});

test('groups take group targets and documents the rest', () => {
  assert.equal(accepts('group:end', { kind: 'group', id: 'x' }), true);
  assert.equal(accepts('doc:a', { kind: 'group', id: 'x' }), false);
  assert.equal(accepts('end:none', { kind: 'doc', id: 'a' }), true);
});

test('titles match ignoring case, and untitled ones as "untitled"', () => {
  assert.equal(matchTitle({ ...doc('a', null, 1), title: 'Release Plan' }, 'plan'), true);
  assert.equal(matchTitle({ ...doc('a', null, 1), title: '' }, 'untit'), true);
  assert.equal(matchTitle({ ...doc('a', null, 1), title: 'x' }, 'y'), false);
});
