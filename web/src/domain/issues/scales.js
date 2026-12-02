// @ts-check
// Number fields can pick from a scale. Values stay numbers, so totals work.
/**
 * @typedef {import('./types.js').Field} Field
 * @typedef {import('./types.js').FieldOption} FieldOption
 * @typedef {{ name: string, value: number }} Step
 * @typedef {{ key: string, label: string, steps: Step[] }} Scale
 */

/** @param {number[]} values @returns {Step[]} */
const steps = (values) => values.map((v) => ({ name: String(v), value: v }));
/** @type {[string, number][]} */
const sizes = [
  ['XS', 1],
  ['S', 2],
  ['M', 3],
  ['L', 5],
  ['XL', 8],
  ['XXL', 13],
];

/** @type {Scale[]} */
export const scales = [
  { key: 'fibonacci', label: 'Fibonacci', steps: steps([0, 1, 2, 3, 5, 8, 13, 21]) },
  { key: 'modified', label: 'Modified Fibonacci', steps: steps([0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100]) },
  { key: 'linear', label: 'Linear', steps: steps([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) },
  { key: 'powers', label: 'Powers of 2', steps: steps([1, 2, 4, 8, 16, 32]) },
  { key: 'tshirt', label: 'T-shirt sizes', steps: sizes.map(([name, value]) => ({ name, value })) },
];
export const defaultScale = scales[0];

/**
 * 'free' (any number), a known scale's key, or 'custom'.
 * @param {FieldOption[]} options
 */
export const scaleOf = (options) =>
  !options.length
    ? 'free'
    : (scales.find(
        (s) =>
          s.steps.length === options.length &&
          s.steps.every((st, i) => st.name === options[i].name && st.value === options[i].value),
      )?.key ?? 'custom');

/** @param {Step[]} list @returns {FieldOption[]} */
export const newSteps = (list) => list.map((st) => ({ id: '', ...st }));

/**
 * The options a field has after switching to a scale.
 * @param {string} key
 * @param {FieldOption[]} current
 * @returns {FieldOption[]}
 */
export function optionsForScale(key, current) {
  const known = scales.find((s) => s.key === key);
  if (known) return newSteps(known.steps);
  if (key === 'free') return [];
  return current.length ? current : newSteps(defaultScale.steps);
}

/** @param {Field} field */
export const describeScale = (field) =>
  field.type === 'number' && field.options.length
    ? (scales.find((s) => s.key === scaleOf(field.options))?.label ?? 'Custom scale') +
      ': ' +
      field.options.map((o) => o.name).join(', ')
    : '';

/** @param {FieldOption[]} options */
export function customScaleError(options) {
  if (!options.length) return 'Add at least one step.';
  if (options.some((o) => !String(o.name).trim() || typeof o.value !== 'number' || Number.isNaN(o.value)))
    return 'Every step needs a label and a number.';
  if (new Set(options.map((o) => o.value)).size !== options.length) return 'Two steps have the same number.';
  return '';
}
