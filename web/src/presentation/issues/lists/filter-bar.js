// @ts-check
// Search box, assignee avatars and dropdown filters, as on the board toolbar.
// Its children (extra controls) follow the filters.
//   <filter-bar .f=${useCardFilter(…)} placeholder="Search list">
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import '../marks/parent-chip.js';
import '../marks/type-icon.js';
import './assignee-toggles.js';

export class FilterBar extends Component {
  static props = {
    /** @type {import('@/application/issues/useCardFilter.js').CardFilterModel | null} */
    f: null,
    placeholder: '',
  };

  setup() {
    this.classList.add('flex', 'flex-wrap', 'items-center', 'gap-2');
    const f = /** @type {import('@/application/issues/useCardFilter.js').CardFilterModel} */ (this.props.f.peek());
    /** @param {import('@ostack/ui/form/ui-checkbox-menu.js').Option} o */
    const parentOption = (o) => html`<parent-chip .parent=${{ key: o.value, title: o.label }}></parent-chip>`;
    /** @param {import('@ostack/ui/form/ui-checkbox-menu.js').Option} o */
    const typeOption = (o) => html`<type-icon type=${o.value}></type-icon> ${o.label}`;

    const text = computed(() => f.filter().text);
    const assignees = computed(() => f.filter().assignees);
    const parents = computed(() => f.filter().parents);
    const types = computed(() => f.filter().types);

    return html`<ui-search-input
        class="w-44"
        label=${() => this.props.placeholder() || 'Search board'}
        .value=${text}
        @update=${(/** @type {CustomEvent<string>} */ e) => f.set({ text: e.detail })}
      ></ui-search-input>
      ${when(
        () => f.people().length || f.hasUnassigned(),
        () => html`<assignee-toggles
          .people=${f.people}
          .unassigned=${f.hasUnassigned}
          .picked=${assignees}
          @toggle=${(/** @type {CustomEvent<string>} */ e) => f.toggleAssignee(e.detail)}
        ></assignee-toggles>`,
      )}
      ${when(
        () => f.parentOptions().length,
        () => html`<ui-checkbox-menu
          label="Epic"
          .options=${f.parentOptions}
          .value=${parents}
          .option=${parentOption}
          @update=${(/** @type {CustomEvent<string[]>} */ e) => f.set({ parents: e.detail })}
        ></ui-checkbox-menu>`,
      )}
      <ui-checkbox-menu
        label="Type"
        .options=${f.typeOptions}
        .value=${types}
        .option=${typeOption}
        @update=${(/** @type {CustomEvent<string[]>} */ e) => f.set({ types: e.detail })}
      ></ui-checkbox-menu>
      ${when(
        f.active,
        () => html`<button type="button" class=${btn({ variant: 'subtle' })} @click=${f.clear}>Clear filters</button>`,
      )}
      ${this.slot()}`;
  }
}
define('filter-bar', FilterBar);
