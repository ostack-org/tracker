// @ts-check
import { computed, define, html } from '@ostack/core/reactive/index.js';
import { useMembers } from '@/application/identity/index.js';
import '@/presentation/identity/index.js';
import { FieldEditorBase, triggerClass } from './editor-base.js';

class UserFieldEditor extends FieldEditorBase {
  setup() {
    this.classList.add('block');
    const { value, editable, variant, org } = this.props;
    const members = useMembers(org);
    const person = computed(() => {
      const m = members.data()?.find((x) => x.id === value());
      return m ? { id: m.id, display_name: m.display_name } : null;
    });

    return html`<user-picker
      org=${org}
      .current=${person}
      .disabled=${computed(() => !editable())}
      @pick=${(/** @type {CustomEvent<string | null>} */ e) => this.emit('save', e.detail)}
    >
      <button type="button" class=${() => triggerClass(variant())}>
        <ui-avatar .person=${person} size=${() => (variant() === 'inline' ? 24 : 20)}></ui-avatar>
        <span class=${() => (person() ? '' : 'text-subtle')}>${() => person()?.display_name ?? 'None'}</span>
      </button>
    </user-picker>`;
  }
}
define('user-field-editor', UserFieldEditor);
