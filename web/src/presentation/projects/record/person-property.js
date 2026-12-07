// @ts-check
// Who leads or owns it. Emits pick with a person's id or null.
//   <person-property label="Lead" org="acme" .person=${p} ?editable=${…}>
import { Component, computed, define, html } from '@ostack/core/reactive/index.js';
import '@/presentation/identity/index.js';

class PersonProperty extends Component {
  static props = { label: '', org: '', person: /** @type {import('@ostack/ui/lib/person.js').Person | null} */ (null), editable: false };

  setup() {
    this.classList.add('contents');
    const { label, org, person, editable } = this.props;
    return html`<ui-property .label=${label}>
      <user-picker org=${org} .current=${person} .disabled=${computed(() => !editable())} @pick=${(/** @type {CustomEvent} */ e) => this.emit('pick', e.detail)}>
        <button type="button" class="field-button">
          <ui-avatar .person=${person} size="24"></ui-avatar>
          <span class=${() => `truncate ${person() ? '' : 'text-subtle'}`}>${() => person()?.display_name ?? 'Unassigned'}</span>
        </button>
      </user-picker>
    </ui-property>`;
  }
}
define('person-property', PersonProperty);
