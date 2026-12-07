// @ts-check
// Who the new item goes to: a person, or automatic.
//   <assignee-field org="acme" .model=${createWorkItem}>
import { Component, define, html, when } from '@ostack/core/reactive/index.js';
import '@/presentation/identity/index.js';

class AssigneeField extends Component {
  static props = { org: '', model: /** @type {import('@/application/boards/useCreateWorkItem.js').CreateWorkItem | null} */ (null) };

  setup() {
    this.classList.add('flex', 'flex-wrap', 'items-center', 'gap-x-3');
    const { form, set, assignee, session } = /** @type {import('@/application/boards/useCreateWorkItem.js').CreateWorkItem} */ (this.props.model.peek());
    return html`<span class="field-label w-full">Assignee</span>
      <user-picker org=${this.props.org} .current=${assignee} @pick=${(/** @type {CustomEvent<string | null>} */ e) => set({ assignee: e.detail })}>
        <button type="button" class="input flex items-center gap-2 text-left">
          <ui-avatar .person=${assignee} size="20"></ui-avatar>
          <span class="flex-1 truncate">${() => assignee()?.display_name ?? 'Automatic'}</span>
          <ui-icon name="chevron-down" size="16" class="text-subtle"></ui-icon>
        </button>
      </user-picker>
      ${when(
        () => form().assignee !== session.me()?.user.id,
        () => html`<button type="button" class="link text-sm" @click=${() => set({ assignee: session.me()?.user.id ?? null })}>Assign to me</button>`,
      )}`;
  }
}
define('assignee-field', AssigneeField);
