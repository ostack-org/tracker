// @ts-check
// A custom field while it is being created or edited.
import { isChoice } from './fields.js';
/**
 * @typedef {import('./types.js').Field} Field
 * @typedef {import('./types.js').FieldOption} FieldOption
 * @typedef {import('./types.js').FieldType} FieldType
 * @typedef {{ id?: string, name: string, type: FieldType, description: string, options: FieldOption[] }} FieldDraft
 */

/** Colours stored with a new choice; they are data, shown as the choice's own colour. */
export const optionColors = ['#3b7be0', '#2f9e64', '#d9701c', '#8b5cf6', '#d0343f', '#0b8bb5', '#b88400', '#c43f95'];

/**
 * @param {Field} [f]
 * @returns {FieldDraft}
 */
export const draftOf = (f) =>
  f
    ? {
        id: f.id,
        name: f.name,
        type: f.type,
        description: f.description ?? '',
        options: f.options.map((o) => ({ ...o })),
      }
    : { name: '', type: 'text', description: '', options: [] };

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
 * What the API takes: choices carry colours, scale steps carry values.
 * @param {FieldDraft} d
 */
export function fieldPayload(d) {
  const id = (/** @type {FieldOption} */ o) => (o.id ? { id: o.id } : {});
  return {
    name: d.name.trim(),
    description: d.description.trim() || null,
    ...(isChoice(d.type) ? { options: d.options.map((o) => ({ ...id(o), name: o.name, color: o.color })) } : {}),
    ...(d.type === 'number'
      ? { options: d.options.map((o) => ({ ...id(o), name: String(o.name).trim(), value: o.value })) }
      : {}),
  };
}
