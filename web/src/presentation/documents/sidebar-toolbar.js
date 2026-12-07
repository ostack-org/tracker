// @ts-check
// Above the sidebar's list: filter, new document, new group and more. Emits hide.
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { btn, menuItem } from '@ostack/ui/index.js';
import { useDocs } from './context.js';

class SidebarToolbar extends Component {
  setup() {
    this.classList.add('flex', 'items-center', 'gap-1', 'px-3', 'pt-3', 'pb-2');
    const { model, newDoc } = useDocs(this);
    const { query, canEdit } = model;
    const icon = btn({ variant: 'subtle', icon: true, compact: true });
    return html`<ui-search-input
        label="Filter documents"
        size="sm"
        class="min-w-0 flex-1"
        .value=${query}
        @update=${(/** @type {CustomEvent<string>} */ e) => query.set(e.detail)}
      ></ui-search-input>
      ${when(
        canEdit,
        () => html`<button type="button" class=${icon} title="New document" aria-label="New document" @click=${() => newDoc()}>
            <ui-icon name="file-plus" size="16"></ui-icon></button
          ><button type="button" class=${icon} title="New group" aria-label="New group" @click=${() => model.createGroup()}>
            <ui-icon name="folder-plus" size="16"></ui-icon>
          </button>
          <ui-popover
            align="end"
            .width=${200}
            .trigger=${() => html`<button type="button" class=${icon} aria-label="More">
              <ui-icon name="ellipsis" size="16"></ui-icon>
            </button>`}
            .content=${(/** @type {() => void} */ close) =>
              menuItem(
                { onClick: () => (close(), this.emit('hide')) },
                html`<ui-icon name="eye-off" size="16"></ui-icon> Hide Documents tab`,
              )}
          ></ui-popover>`,
      )}`;
  }
}
define('sidebar-toolbar', SidebarToolbar);
