import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appliesTo, appliesToLabel, visibleCustomFields } from './fields.js';
import { draftOf, fieldPayload, storyPointTypes } from './fieldDraft.js';

const types = [
  { id: 'story', name: 'Story' },
  { id: 'task', name: 'Task' },
  { id: 'epic', name: 'Epic' },
];
const field = (extra = {}) => ({ id: 'f', name: 'F', type: 'number', description: null, options: [], space_specific: false, issue_types: [], ...extra });
const points = field({ id: 'sp', name: 'Story points', issue_types: ['story'] });

test('a field limited to some types applies to those only; an open one to all', () => {
  assert.equal(appliesTo(points, 'story'), true);
  assert.equal(appliesTo(points, 'task'), false);
  assert.equal(appliesTo(points, undefined), false);
  assert.equal(appliesTo(field(), 'task'), true);
});

test('a work item shows only the custom fields its type takes', () => {
  const layout = { items: [{ key: 'sp', hidden: false, required: false }, { key: 'f', hidden: false, required: false }], custom: false, fields: [points, field()] };
  assert.deepEqual(visibleCustomFields(layout, 'task').map((f) => f.id), ['f']);
  assert.deepEqual(visibleCustomFields(layout, 'story').map((f) => f.id), ['sp', 'f']);
});

test('settings name the types of a limited field', () => {
  assert.equal(appliesToLabel(points, types), 'Only Story');
  assert.equal(appliesToLabel(field(), types), '');
});

test('a draft checks every type of an open field, and saving them all opens it again', () => {
  assert.deepEqual(draftOf(field(), types).issue_types, ['story', 'task', 'epic']);
  assert.deepEqual(draftOf(points, types).issue_types, ['story']);
  assert.deepEqual(draftOf(undefined, types).issue_types, ['story', 'task', 'epic']);
  assert.deepEqual(fieldPayload(draftOf(field(), types), types).issue_types, []);
  assert.deepEqual(fieldPayload({ ...draftOf(field(), types), issue_types: ['task', 'story'] }, types).issue_types, ['story', 'task']);
});

test('story points go on stories', () => {
  assert.deepEqual(storyPointTypes(types), ['story']);
});
