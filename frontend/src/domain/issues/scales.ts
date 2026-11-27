// Number fields can pick from a scale. Values stay numbers, so totals work.
import type { Field, FieldOption } from './types';

export interface Step {
  name: string;
  value: number;
}
export interface Scale {
  key: string;
  label: string;
  steps: Step[];
}

const steps = (values: number[]): Step[] => values.map((v) => ({ name: String(v), value: v }));
const sizes: [string, number][] = [
  ['XS', 1],
  ['S', 2],
  ['M', 3],
  ['L', 5],
  ['XL', 8],
  ['XXL', 13],
];

export const scales: Scale[] = [
  { key: 'fibonacci', label: 'Fibonacci', steps: steps([0, 1, 2, 3, 5, 8, 13, 21]) },
  {
    key: 'modified',
    label: 'Modified Fibonacci',
    steps: steps([0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100]),
  },
  { key: 'linear', label: 'Linear', steps: steps([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) },
  { key: 'powers', label: 'Powers of 2', steps: steps([1, 2, 4, 8, 16, 32]) },
  { key: 'tshirt', label: 'T-shirt sizes', steps: sizes.map(([name, value]) => ({ name, value })) },
];
export const defaultScale = scales[0]!;

/** 'free' (any number), a known scale's key, or 'custom'. */
export const scaleOf = (options: FieldOption[]) =>
  !options.length
    ? 'free'
    : (scales.find(
        (s) =>
          s.steps.length === options.length &&
          s.steps.every((st, i) => st.name === options[i]!.name && st.value === options[i]!.value),
      )?.key ?? 'custom');

export const newSteps = (list: Step[]): FieldOption[] => list.map((st) => ({ id: '', ...st }));

/** The options a field has after switching to a scale. */
export function optionsForScale(key: string, current: FieldOption[]): FieldOption[] {
  const known = scales.find((s) => s.key === key);
  if (known) return newSteps(known.steps);
  if (key === 'free') return [];
  return current.length ? current : newSteps(defaultScale.steps);
}

export const describeScale = (field: Field) =>
  field.type === 'number' && field.options.length
    ? (scales.find((s) => s.key === scaleOf(field.options))?.label ?? 'Custom scale') +
      ': ' +
      field.options.map((o) => o.name).join(', ')
    : '';

export function customScaleError(options: FieldOption[]): string {
  if (!options.length) return 'Add at least one step.';
  if (
    options.some(
      (o) => !String(o.name).trim() || typeof o.value !== 'number' || Number.isNaN(o.value),
    )
  )
    return 'Every step needs a label and a number.';
  if (new Set(options.map((o) => o.value)).size !== options.length)
    return 'Two steps have the same number.';
  return '';
}
