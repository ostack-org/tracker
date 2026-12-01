import { dayMonth } from '@/shared/lib/format';
import type { Field, FieldOption, FieldType, FieldValue, Layout } from './types';

/** Built-in fields a layout orders; anything else is a custom field id. */
export const layoutKeys = {
  priority: 'Priority',
  parent: 'Parent',
  labels: 'Labels',
  reporter: 'Reporter',
} as const;
export const fieldTypeNames: Record<FieldType, string> = {
  text: 'Text',
  number: 'Number',
  date: 'Date',
  checkbox: 'Checkbox',
  select: 'Select list',
  multi_select: 'Multi-select list',
  user: 'Person',
  url: 'URL',
};
export const isChoice = (type: FieldType) => type === 'select' || type === 'multi_select';
/** A number field with options is a scale: pick a step, store its number. */
export const isScale = (field: Field) => field.type === 'number' && field.options.length > 0;

const fallbackDetails = ['parent', 'labels', 'priority', 'reporter'];
/** The details a work item shows, in the layout's order, minus hidden ones. */
export function visibleDetails(
  layout: Layout | undefined,
): { key: string; field: Field | undefined }[] {
  if (!layout) return fallbackDetails.map((key) => ({ key, field: undefined }));
  return layout.items
    .filter((it) => !it.hidden)
    .map((it) => ({ key: it.key, field: layout.fields.find((f) => f.id === it.key) }));
}
export const isShown = (layout: Layout | undefined, key: string) =>
  !layout?.items.some((it) => it.key === key && it.hidden);
/** Built-in fields a layout can make required; custom fields always can be. */
export const requirableKeys = ['labels'];
export const canRequire = (key: string) => requirableKeys.includes(key) || !(key in layoutKeys);
export const isRequired = (layout: Layout | undefined, key: string) =>
  !!layout?.items.some((it) => it.key === key && it.required && !it.hidden);
export const visibleCustomFields = (layout: Layout | undefined) =>
  visibleDetails(layout).flatMap((d) => (d.field ? [d.field] : []));

/** A value as a short label, or null when there is nothing worth showing. */
export function formatFieldValue(field: Field, v: FieldValue | undefined): string | null {
  if (v == null || v === '' || v === false) return null;
  const option = (id: string) => field.options.find((o) => o.id === id)?.name ?? '?';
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
      const label = field.options.find((o: FieldOption) => o.value === v)?.name; // a scale step, like "M"
      if (label && label !== String(v)) return label;
      return `${v} ${field.name.toLowerCase().includes('point') ? 'pts' : ''}`.trim();
    }
    case 'user':
      return null;
    default:
      return String(v);
  }
}
