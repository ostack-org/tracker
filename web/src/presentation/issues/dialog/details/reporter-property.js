// @ts-check
import { Component, computed, define, html } from '@ostack/core/reactive/index.js';
import '@/presentation/identity/index.js';
import { useProperty } from './useProperty.js';

class ReporterProperty extends Component {
  setup() {
    this.classList.add('contents');
    const { work, issue, canEdit, update } = useProperty(this);
    const reporter = computed(() => issue().reporter ?? null);
    const locked = computed(() => !canEdit());

    return html`<ui-property label="Reporter">
      <user-picker
        org=${work.org()}
        .current=${reporter}
        .disabled=${locked}
        .allowNone=${false}
        @pick=${(/** @type {CustomEvent<string | null>} */ e) => e.detail && update({ reporter_id: e.detail })}
      >
        <button
          type="button"
          class="-ml-1 flex items-center gap-2 whitespace-nowrap rounded-md py-1 pl-1 pr-2 text-left hover:bg-hover"
        >
          <ui-avatar .person=${reporter} size="24"></ui-avatar>${() => reporter()?.display_name ?? 'None'}
        </button>
      </user-picker>
    </ui-property>`;
  }
}
define('reporter-property', ReporterProperty);
