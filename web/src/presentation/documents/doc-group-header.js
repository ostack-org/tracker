// @ts-check
// A group's name (renamed in place), count and actions. Dragging it reorders.
//   <doc-group-header .group=${g} .count=${3}>
import { Component, computed, define, effect, html, when } from '@ostack/core/reactive/index.js';
import { announce, askToConfirm, autofocus, btn, menuItem, typed } from '@ostack/ui/index.js';
import { useDocs } from './context.js';

class DocGroupHeader extends Component {
  static props = {
    group: /** @type {import('@/domain/documents/types.js').DocGroup | null} */ (null),
    count: 0,
  };

  setup() {
    this.classList.add('block');
    const ctx = useDocs(this);
    const { model, drag, newDoc } = ctx;
    const { canEdit, collapsed, renaming, name, finishRename, startRename } = model;
    const { over, start, enter, drop } = drag;
    const { group, count } = this.props;
    const g = () => /** @type {import('@/domain/documents/types.js').DocGroup} */ (group());
    const editing = computed(() => renaming() === g().id);
    const hidden = btn({ variant: 'subtle', icon: true });

    async function remove() {
      const { id, name: title } = g();
      const n = model.inGroup(id).length;
      const sure = await askToConfirm({
        title: `Delete the group “${title}”?`,
        message: n ? `Its ${n} document${n > 1 ? 's' : ''} will be kept, without a group.` : undefined,
        action: 'Delete group',
        danger: true,
      });
      if (sure) model.removeGroup(id);
    }
    /** @param {-1 | 1} direction */
    const shift = async (direction) => {
      if (await model.shift({ kind: 'group', id: g().id }, direction)) announce(`${g().name} moved ${direction < 0 ? 'up' : 'down'}`);
    };
    const reveal = `${hidden} size-6 opacity-0 group-hover/g:opacity-100 focus:opacity-100`;

    return html`<div
      class=${() => `group/g flex h-7 items-center gap-1 rounded-md pr-1 hover:bg-hover ${over() === `group:${g().id}` ? 'drop-before' : ''}`}
      .draggable=${() => canEdit() && !editing()}
      @dragstart=${(/** @type {DragEvent} */ e) => start(e, { kind: 'group', id: g().id })}
      @dragover=${(/** @type {DragEvent} */ e) => enter(e, `group:${g().id}`)}
      @drop=${(/** @type {DragEvent} */ e) => (e.stopPropagation(), drop(e))}
    >
      <button
        type="button"
        class="flex min-w-0 flex-1 cursor-pointer items-center gap-1 pl-1 text-left text-xs font-semibold text-subtle"
        @click=${() => model.collapse(g().id, !collapsed()[g().id])}
      >
        <ui-icon name=${() => (collapsed()[g().id] ? 'chevron-right' : 'chevron-down')} size="14" class="shrink-0"></ui-icon>
        ${when(
          editing,
          () => html`<input
            class="input h-6 px-1 text-xs"
            maxlength="100"
            aria-label="Group name"
            .value=${name}
            @input=${typed(name)}
            @click=${(/** @type {Event} */ e) => e.stopPropagation()}
            @keydown=${(/** @type {KeyboardEvent} */ e) => {
              if (e.key === 'Enter') (e.preventDefault(), finishRename());
              else if (e.key === 'Escape') (e.preventDefault(), renaming.set(''));
            }}
            @blur=${finishRename}
            ref=${(/** @type {HTMLInputElement} */ el) => (autofocus(el), requestAnimationFrame(() => el.select()))}
          />`,
          () => html`<span class="truncate">${() => g().name}</span
            ><span class="ml-1 font-normal text-subtlest">${count}</span>`,
        )}
      </button>
      ${when(
        () => canEdit() && !editing(),
        () => html`<button
            type="button"
            class=${reveal}
            title=${() => `New document in ${g().name}`}
            aria-label=${() => `New document in ${g().name}`}
            @click=${() => newDoc(g().id)}
          >
            <ui-icon name="plus" size="14"></ui-icon>
          </button>
          <ui-popover
            align="end"
            .width=${180}
            .trigger=${() => html`<button type="button" class=${reveal} aria-label=${() => `${g().name} actions`}>
              <ui-icon name="ellipsis" size="14"></ui-icon>
            </button>`}
            .content=${(/** @type {() => void} */ close) => html`${menuItem(
                { onClick: () => (close(), shift(-1)) },
                html`<ui-icon name="chevron-up" size="16"></ui-icon> Move up`,
              )}${menuItem(
                { onClick: () => (close(), shift(1)) },
                html`<ui-icon name="chevron-down" size="16"></ui-icon> Move down`,
              )}${menuItem(
                { onClick: () => (close(), startRename(g())) },
                html`<ui-icon name="pencil" size="16"></ui-icon> Rename`,
              )}${menuItem(
                { danger: true, onClick: () => (close(), remove()) },
                html`<ui-icon name="trash2" size="16"></ui-icon> Delete group`,
              )}`}
          ></ui-popover>`,
      )}
    </div>`;
  }
}
define('doc-group-header', DocGroupHeader);
