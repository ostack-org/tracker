// @ts-check
// Above the title: group, last edit, save state and the document's actions.
// Emits move (a group id or null) and remove.
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { ago } from '@/shared/lib/format.js';
import { btn, menuItem } from '@ostack/ui/index.js';

class DocMeta extends Component {
  static props = {
    doc: /** @type {import('@/domain/documents/types.js').Doc | null | undefined} */ (null),
    groups: /** @type {import('@/domain/documents/types.js').DocGroup[]} */ ([]),
    canEdit: false,
    state: /** @type {import('@ostack/ui/feedback/ui-save-state.js').SaveState} */ (''),
    error: '',
  };

  setup() {
    this.classList.add('mb-2', 'flex', 'h-6', 'items-center', 'gap-2', 'text-xs', 'text-subtlest');
    const { doc, groups, canEdit, state, error } = this.props;
    const groupName = computed(() => groups().find((g) => g.id === doc()?.group_id)?.name);
    /** @param {() => void} close */
    const actions = (close) => html`<div class="menu-heading">Move to group</div>
      ${each(
        groups,
        (g) => g.id,
        (g) =>
          menuItem(
            { selected: () => doc()?.group_id === g.id, check: true, onClick: () => (close(), this.emit('move', g.id)) },
            html`<ui-icon name="folder" size="16"></ui-icon> <span class="flex-1 truncate">${g.name}</span>`,
          ),
      )}
      ${when(
        () => doc()?.group_id,
        () =>
          menuItem(
            { onClick: () => (close(), this.emit('move', null)) },
            html`<ui-icon name="folder-minus" size="16"></ui-icon> No group`,
          ),
      )}
      ${when(() => !groups().length, () => html`<p class="px-3 py-1.5 text-sm text-subtlest">No groups yet</p>`)}
      <div class="my-1 border-t border-border"></div>
      ${menuItem(
        { danger: true, onClick: () => (close(), this.emit('remove')) },
        html`<ui-icon name="trash2" size="16"></ui-icon> Delete document`,
      )}`;

    return html`${when(
        groupName,
        () => html`<span class="flex items-center gap-1"><ui-icon name="folder" size="12"></ui-icon> ${groupName}</span
          ><span>·</span>`,
      )}
      ${when(
        doc,
        () => html`<span
          >Edited ${() => ago(doc()?.updated_at ?? '')}${() => (doc()?.updated_by ? ` by ${doc()?.updated_by?.display_name}` : '')}</span
        >`,
      )}
      <ui-save-state .state=${state} class="ml-auto">
        <span slot="error" title=${error}>Couldn’t save. Keep typing to retry.</span>
      </ui-save-state>
      ${when(
        canEdit,
        () => html`<ui-popover
          align="end"
          .width=${220}
          .trigger=${() => html`<button type="button" class=${`${btn({ variant: 'subtle', icon: true, compact: true })} -my-1`} aria-label="Document actions">
            <ui-icon name="ellipsis" size="16"></ui-icon>
          </button>`}
          .content=${actions}
        ></ui-popover>`,
      )}`;
  }
}
define('doc-meta', DocMeta);
