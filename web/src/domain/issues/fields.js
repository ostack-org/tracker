// @ts-check
import { dayMonth } from '../../shared/lib/format.js';
/**
 * @typedef {import('./types.js').Field} Field
 * @typedef {import('./types.js').FieldType} FieldType
 * @typedef {import('./types.js').FieldValue} FieldValue
 * @typedef {import('./types.js').Layout} Layout
 */

/** Built-in fields a layout orders; anything else is a custom field id. */
export const layoutKeys = Object.freeze({
  priority: 'Priority',
  parent: 'Parent',
  labels: 'Labels',
  reporter: 'Reporter',
});
/** @type {Record<FieldType, string>} */
export const fieldTypeNames = {
  text: 'Text',
  number: 'Number',
  date: 'Date',
  checkbox: 'Checkbox',
  select: 'Select list',
  multi_select: 'Multi-select list',
  user: 'Person',
  url: 'URL',
};
/** @param {FieldType} type */
export const isChoice = (type) => type === 'select' || type === 'multi_select';
/**
 * A number field with options is a scale: pick a step, store its number.
 * @param {Field} field
 */
export const isScale = (field) => field.type === 'number' && field.options.length > 0;

/**
 * Whether work items of a type take the field. Values it holds on other types
 * are kept by the server but not shown.
 * @param {Field} field
 * @param {string | undefined} typeId
 */
export const appliesTo = (field, typeId) => !field.issue_types?.length || (!!typeId && field.issue_types.includes(typeId));

const fallbackDetails = ['parent', 'labels', 'priority', 'reporter'];
/**
 * The details a work item of a type shows, in the layout's order, minus
 * hidden ones and custom fields the type doesn't take.
 * @param {Layout | undefined} layout
 * @param {string | undefined} typeId
 * @returns {{ key: string, field: Field | undefined }[]}
 */
export function visibleDetails(layout, typeId) {
  if (!layout) return fallbackDetails.map((key) => ({ key, field: undefined }));
  return layout.items
    .filter((it) => !it.hidden)
    .map((it) => ({ key: it.key, field: layout.fields.find((f) => f.id === it.key) }))
    .filter((d) => !d.field || appliesTo(d.field, typeId));
}
/**
 * @param {Layout | undefined} layout
 * @param {string} key
 */
export const isShown = (layout, key) => !layout?.items.some((it) => it.key === key && it.hidden);
/** Built-in fields a layout can make required; custom fields always can be. */
export const requirableKeys = ['labels'];
/** @param {string} key */
export const canRequire = (key) => requirableKeys.includes(key) || !(key in layoutKeys);
/**
 * @param {Layout | undefined} layout
 * @param {string} key
 */
export const isRequired = (layout, key) =>
  !!layout?.items.some((it) => it.key === key && it.required && !it.hidden);
/** @param {Layout | undefined} layout @param {string | undefined} typeId */
export const visibleCustomFields = (layout, typeId) =>
  visibleDetails(layout, typeId).flatMap((d) => (d.field ? [d.field] : []));

/**
 * Which types a field applies to, for a settings list: nothing when all.
 * @param {Field} field
 * @param {{ id: string, name: string }[]} types
 */
export function appliesToLabel(field, types) {
  if (!field.issue_types?.length) return '';
  const names = types.filter((t) => field.issue_types.includes(t.id)).map((t) => t.name);
  return names.length ? `Only ${names.join(', ')}` : 'No work item types';
}

/**
 * A value as a short label, or null when there is nothing worth showing.
 * @param {Field} field
 * @param {FieldValue | undefined} v
 * @returns {string | null}
 */
export function formatFieldValue(field, v) {
  if (v == null || v === '' || v === false) return null;
  const option = (/** @type {string} */ id) => field.options.find((o) => o.id === id)?.name ?? '?';
  switch (field.type) {
    case 'checkbox':
      return field.name;
    case 'select':
      return option(String(v));
    case 'multi_select':
      return Array.isArray(v) && v.length ? v.map(option).join(', ') : null;
    case 'date':
      return dayMonth(String(v));
    case 'number': {
      const label = field.options.find((o) => o.value === v)?.name; // a scale step, like "M"
      if (label && label !== String(v)) return label;
      return `${v} ${field.name.toLowerCase().includes('point') ? 'pts' : ''}`.trim();
    }
    case 'user':
      return null;
    default:
      return String(v);
  }
}
