// @ts-check
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import '@/presentation/identity/index.js';
import { useProperty } from './useProperty.js';

class AssigneeProperty extends Component {
  setup() {
    this.classList.add('contents');
    const { work, issue, canEdit, update } = useProperty(this);
    const assignee = computed(() => issue().assignee ?? null);
    const locked = computed(() => !canEdit());
    const meId = () => work.session.me()?.user.id;
    const canAssignToMe = computed(() => canEdit() && assignee()?.id !== meId());

    return html`<ui-property label="Assignee" value-class="flex flex-wrap items-center gap-x-3">
      <user-picker
        org=${work.org()}
        .current=${assignee}
        .disabled=${locked}
        @pick=${(/** @type {CustomEvent<string | null>} */ e) => update({ assignee_id: e.detail })}
      >
        <button
          type="button"
          class="-ml-1 flex items-center gap-2 whitespace-nowrap rounded-md py-1 pl-1 pr-2 text-left hover:bg-hover"
        >
          <ui-avatar .person=${assignee} size="24"></ui-avatar
          ><span class=${() => (assignee() ? '' : 'text-subtle')}>${() => assignee()?.display_name ?? 'Unassigned'}</span>
        </button>
      </user-picker>
      ${when(
        canAssignToMe,
        () => html`<button type="button" class="link text-sm" @click=${() => update({ assignee_id: meId() })}>
          Assign to me
        </button>`,
      )}
    </ui-property>`;
  }
}
define('assignee-property', AssigneeProperty);
