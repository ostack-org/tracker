// @ts-check
// A custom field while it is being created or edited.
import { isChoice } from './fields.js';
/**
 * @typedef {import('./types.js').Field} Field
 * @typedef {import('./types.js').FieldOption} FieldOption
 * @typedef {import('./types.js').FieldType} FieldType
 * @typedef {{ id: string, name: string }} TypeRef
 * @typedef {{ id?: string, name: string, type: FieldType, description: string, options: FieldOption[], issue_types: string[] }} FieldDraft
 *   issue_types lists every type the field applies to, all of them when it applies to all
 */

/** Colours stored with a new choice; they are data, shown as the choice's own colour. */
export const optionColors = ['#3b7be0', '#2f9e64', '#d9701c', '#8b5cf6', '#d0343f', '#0b8bb5', '#b88400', '#c43f95'];

/**
 * @param {Field | undefined} f
 * @param {TypeRef[]} types the work item types it may apply to
 * @returns {FieldDraft}
 */
export const draftOf = (f, types) => {
  const all = types.map((t) => t.id);
  return f
    ? {
        id: f.id,
        name: f.name,
        type: f.type,
        description: f.description ?? '',
        options: f.options.map((o) => ({ ...o })),
        issue_types: f.issue_types?.length ? all.filter((id) => f.issue_types.includes(id)) : all,
      }
    : { name: '', type: 'text', description: '', options: [], issue_types: all };
};

/**
 * Story points size stories: epics and initiatives roll up their stories,
 * and tasks and sub-tasks are steps of them.
 * @param {TypeRef[]} types
 */
export const storyPointTypes = (types) => types.filter((t) => t.name.toLowerCase() === 'story').map((t) => t.id);

/**
 * Adds a choice unless it is blank or already there.
 * @param {FieldDraft} draft
 * @param {string} name
 */
export function addOption(draft, name) {
  const n = name.trim();
  if (!n || draft.options.some((o) => o.name.toLowerCase() === n.toLowerCase())) return;
  draft.options.push({
    id: '',
    name: n,
    color: optionColors[draft.options.length % optionColors.length],
  });
}

/**
 * What the API takes: choices carry colours, scale steps carry values, and
 * a field that applies to every type sends none, so new types take it too.
 * @param {FieldDraft} d
 * @param {TypeRef[]} types the work item types it may apply to
 */
export function fieldPayload(d, types) {
  const id = (/** @type {FieldOption} */ o) => (o.id ? { id: o.id } : {});
  const every = types.every((t) => d.issue_types.includes(t.id));
  return {
    name: d.name.trim(),
    description: d.description.trim() || null,
    issue_types: every ? [] : types.filter((t) => d.issue_types.includes(t.id)).map((t) => t.id),
    ...(isChoice(d.type) ? { options: d.options.map((o) => ({ ...id(o), name: o.name, color: o.color })) } : {}),
    ...(d.type === 'number'
      ? { options: d.options.map((o) => ({ ...id(o), name: String(o.name).trim(), value: o.value })) }
      : {}),
  };
}
