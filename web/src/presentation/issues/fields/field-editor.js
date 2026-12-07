// @ts-check
// Edits one custom field value with the editor for its type. A new field type
// needs an editor and an entry in `editors` here, and nothing else. Emits save.
//   <field-editor .field=${f} .value=${v} org="acme" .editable=${true} variant="inline">
import { Component, computed, define, effect } from '@ostack/core/reactive/index.js';
import { isScale } from '@/domain/issues/fields.js';
import './checkbox-field-editor.js';
import './input-field-editor.js';
import './multi-select-field-editor.js';
import './scale-field-editor.js';
import './select-field-editor.js';
import './user-field-editor.js';
import { FieldEditorBase } from './editor-base.js';

/** @type {Record<import('@/domain/issues/types.js').FieldType, string>} */
const editors = {
  text: 'input-field-editor',
  url: 'input-field-editor',
  number: 'input-field-editor',
  date: 'input-field-editor',
  checkbox: 'checkbox-field-editor',
  select: 'select-field-editor',
  multi_select: 'multi-select-field-editor',
  user: 'user-field-editor',
};

export class FieldEditor extends FieldEditorBase {
  setup() {
    this.classList.add('block');
    const p = this.props;
    const tag = computed(() => {
      const f = p.field();
      return !f ? '' : isScale(f) ? 'scale-field-editor' : editors[f.type];
    });
    // The editor element is replaced only when the field's kind of editor changes.
    return () => {
      const name = tag();
      if (!name) return null;
      const el = /** @type {FieldEditorBase} */ (document.createElement(name));
      effect(() => {
        el.field = p.field();
        el.value = p.value();
        el.org = p.org();
        el.editable = p.editable();
        el.variant = p.variant();
      });
      el.addEventListener('save', (e) => this.emit('save', /** @type {CustomEvent} */ (e).detail));
      return el;
    };
  }
}
define('field-editor', FieldEditor);
