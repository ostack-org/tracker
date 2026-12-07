// @ts-check
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { menuItem } from '@ostack/ui/index.js';
import { useSearch } from '@/application/issues/queries.js';
import { canBeParented, isParentLevel } from '@/domain/issues/hierarchy.js';
import '../../marks/parent-chip.js';
import '../../marks/type-icon.js';
import { useProperty } from './useProperty.js';

class ParentProperty extends Component {
  setup() {
    this.classList.add('contents');
    const { work, goTo, issue, canEdit, update } = useProperty(this);
    const parent = computed(() => issue().parent ?? null);
    const editable = computed(() => canEdit() && canBeParented(issue()));

    /** @param {() => void} close */
    const content = (close) => {
      // Searched only while the menu is open.
      const search = useSearch(work.org, () => ({ spaces: [work.item()?.space ?? ''] }), 300);
      const parents = computed(() =>
        (search.data() ?? []).filter((c) => isParentLevel(c.hierarchy_level, issue().type.hierarchy_level)),
      );
      return html`${menuItem(
          { selected: () => !parent(), onClick: () => (close(), update({ parent: null })) },
          'None',
        )}
        ${each(
          parents,
          (p) => p.key,
          (p) =>
            menuItem(
              { selected: () => parent()?.key === p.key, onClick: () => (close(), update({ parent: p.key })) },
              html`<type-icon type=${p.type}></type-icon><span class="key shrink-0 text-subtlest">${p.key}</span
                ><span class="truncate">${p.title}</span>`,
            ),
        )}
        ${when(
          () => !parents().length,
          () => html`<p class="px-3 py-2 text-subtlest">No possible parents in this space</p>`,
        )}`;
    };

    return html`<ui-property label="Parent">
      ${when(
        editable,
        () => html`<ui-popover
          width="320"
          .trigger=${() => html`<button type="button" class="field-button">
            ${() => (parent() ? html`<parent-chip .parent=${parent}></parent-chip>` : html`<span class="text-subtle">None</span>`)}
          </button>`}
          .content=${content}
        ></ui-popover>`,
        () => html`<div class="py-1.5">
          ${() =>
            parent()
              ? html`<button type="button" class="link" @click=${() => goTo(/** @type {{ key: string }} */ (parent()).key)}>
                  ${parent()?.key} ${parent()?.title}
                </button>`
              : html`<span class="text-subtle">None</span>`}
        </div>`,
      )}
    </ui-property>`;
  }
}
define('parent-property', ParentProperty);
