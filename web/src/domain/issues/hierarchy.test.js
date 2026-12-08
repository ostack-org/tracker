import assert from 'node:assert/strict';
import { test } from 'node:test';
import { childKind, offeredOnCreate } from './hierarchy.js';

const types = [
  { id: 'i', name: 'Initiative', description: null, hierarchy_level: 2, space_specific: false },
  { id: 'e', name: 'Epic', description: null, hierarchy_level: 1, space_specific: false },
  { id: 't', name: 'Task', description: null, hierarchy_level: 0, space_specific: false },
  { id: 's', name: 'Story', description: null, hierarchy_level: 0, space_specific: false },
  { id: 'b', name: 'Bug', description: null, hierarchy_level: 0, space_specific: false },
  { id: 'st', name: 'Sub-task', description: null, hierarchy_level: -1, space_specific: false },
];
/** @param {number} level */
const item = (level) => /** @type {any} */ ({ type: { hierarchy_level: level } });

test('a child of an epic may be any standard type and is a story by default', () => {
  const kind = childKind(item(1), types);
  assert.deepEqual(kind.types, ['Task', 'Story', 'Bug']);
  assert.equal(kind.type, 'Story');
});

test('without a Story type the first standard type is the default', () => {
  const kind = childKind(item(1), types.filter((t) => t.name !== 'Story'));
  assert.equal(kind.type, 'Task');
});

test('a child of an initiative is an epic; of a standard item, a sub-task', () => {
  assert.deepEqual(childKind(item(2), types).types, ['Epic']);
  const sub = childKind(item(0), types);
  assert.deepEqual(sub.types, ['Sub-task']);
  assert.equal(sub.noun, 'subtask');
});

test('the create form offers epics and standard types only', () => {
  assert.deepEqual(types.filter(offeredOnCreate).map((t) => t.name), ['Epic', 'Task', 'Story', 'Bug']);
});
