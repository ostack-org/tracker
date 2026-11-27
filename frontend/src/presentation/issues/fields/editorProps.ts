import type { Field, FieldValue } from '@/domain/issues/types';

/** inline: blends into a details panel; form: a regular input in a form. */
export interface FieldEditorProps {
  field: Field;
  value: FieldValue | undefined;
  org: string;
  editable: boolean;
  variant: 'inline' | 'form';
}

export const triggerClass = (variant: FieldEditorProps['variant']) =>
  variant === 'inline' ? 'field-button' : 'input flex items-center gap-2 text-left';
export const tint = (color?: string) =>
  color
    ? {
        background: `color-mix(in srgb, ${color} 18%, transparent)`,
        color: 'var(--text)',
        boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${color} 45%, transparent)`,
      }
    : {};
