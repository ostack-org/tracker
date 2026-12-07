// @ts-check
// What every field editor shares: its props, and the look of its trigger.
// inline blends into a details panel; form is a regular input in a form.
// An editor emits save with the new value.
import { Component } from '@ostack/core/reactive/index.js';

/** @typedef {import('@/domain/issues/types.js').Field} Field */
/** @typedef {import('@/domain/issues/types.js').FieldValue} FieldValue */

export class FieldEditorBase extends Component {
  static props = {
    field: /** @type {Field | null} */ (null),
    value: /** @type {FieldValue | undefined} */ (undefined),
    org: '',
    editable: true,
    variant: /** @type {'inline' | 'form'} */ ('inline'),
  };

  /** The field, which is set before the editor shows. */
  get fieldNow() {
    return /** @type {Field} */ (this.props.field.peek());
  }
}

/** @param {'inline' | 'form'} variant */
export const triggerClass = (variant) => (variant === 'inline' ? 'field-button' : 'input flex items-center gap-2 text-left');

/** @param {string} [color] */
export const tint = (color) =>
  color
    ? {
        background: `color-mix(in srgb, ${color} 18%, transparent)`,
        color: 'var(--text)',
        'box-shadow': `inset 0 0 0 1px color-mix(in srgb, ${color} 45%, transparent)`,
      }
    : {};

/** A choice's colour dot. @param {string} [color] */
export const dotStyle = (color) => ({ background: color ?? 'var(--border-bold)' });
