// A custom field while it is being created or edited.
import { isChoice } from './fields';
import type { Field, FieldOption, FieldType } from './types';

export interface FieldDraft {
  id?: string;
  name: string;
  type: FieldType;
  description: string;
  options: FieldOption[];
}

export const optionColors = [
  '#3b7be0',
  '#2f9e64',
  '#d9701c',
  '#8b5cf6',
  '#d0343f',
  '#0b8bb5',
  '#b88400',
  '#c43f95',
];

export const draftOf = (f?: Field): FieldDraft =>
  f
    ? {
        id: f.id,
        name: f.name,
        type: f.type,
        description: f.description ?? '',
        options: f.options.map((o) => ({ ...o })),
      }
    : { name: '', type: 'text', description: '', options: [] };

/** Adds a choice unless it is blank or already there. */
export function addOption(draft: FieldDraft, name: string) {
  const n = name.trim();
  if (!n || draft.options.some((o) => o.name.toLowerCase() === n.toLowerCase())) return;
  draft.options.push({
    id: '',
    name: n,
    color: optionColors[draft.options.length % optionColors.length],
  });
}

/** What the API takes: choices carry colours, scale steps carry values. */
export function fieldPayload(d: FieldDraft) {
  const id = (o: FieldOption) => (o.id ? { id: o.id } : {});
  return {
    name: d.name.trim(),
    description: d.description.trim() || null,
    ...(isChoice(d.type)
      ? { options: d.options.map((o) => ({ ...id(o), name: o.name, color: o.color })) }
      : {}),
    ...(d.type === 'number'
      ? {
          options: d.options.map((o) => ({
            ...id(o),
            name: String(o.name).trim(),
            value: o.value,
          })),
        }
      : {}),
  };
}
