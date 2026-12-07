// @ts-check
// Adds a view to a space: a board of some type, or the Documents tab.
//   <add-view-dialog org="acme" space="PAY" space-name="Payments" ?has-documents=${…} @close=${…}>
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useAddView } from './use-add-view.js';

const types = [
  { value: 'kanban', label: 'Kanban', hint: 'Visualize a continuous flow of work across status columns.', icon: 'square-kanban' },
  { value: 'scrum', label: 'Scrum', hint: 'Plan work in time-boxed sprints from a backlog.', icon: 'columns3' },
  { value: 'list', label: 'List', hint: 'A ranked list of every matching work item.', icon: 'list' },
  { value: 'docs', label: 'Documents', hint: 'Specs, plans and notes in markdown, grouped however you like.', icon: 'file-text' },
];

class AddViewDialog extends Component {
  static props = { org: '', space: '', spaceName: '', hasDocuments: false };

  setup() {
    const { org, space, spaceName, hasDocuments } = this.props;
    const { form, set, create } = useAddView(
      () => ({ org: org(), space: space(), spaceName: spaceName() || undefined }),
      () => this.emit('close'),
    );
    const options = computed(() => types.filter((t) => t.value !== 'docs' || !hasDocuments()));
    /** @param {string} key */
    const text = (key) => (/** @type {Event} */ e) => set({ [key]: /** @type {HTMLInputElement} */ (e.target).value });

    return html`<ui-modal title="Add a view" @close=${() => this.emit('close')}>
      <form id="new-board" class="space-y-4" @submit=${(/** @type {Event} */ e) => (e.preventDefault(), create.mutate(undefined))}>
        <div class="grid gap-2">
          ${each(
            options,
            (t) => t.value,
            (t) => html`<label
              class=${() => `flex cursor-pointer items-start gap-3 rounded-md border p-3 ${form().type === t.value ? 'border-brand bg-selected' : 'border-border hover:bg-hover'}`}
            >
              <input type="radio" name="view-type" class="sr-only" .checked=${() => form().type === t.value} @change=${() => set({ type: /** @type {any} */ (t.value) })} />
              <ui-icon name=${t.icon} size="20" class="mt-0.5 text-subtle"></ui-icon>
              <span><span class="block font-semibold text-text">${t.label}</span><span class="text-sm text-subtle">${t.hint}</span></span>
            </label>`,
          )}
        </div>
        ${when(
          () => form().type !== 'docs',
          () => html`<ui-field label="Name"
              ><input
                class="input"
                placeholder=${() => `${spaceName()} ${form().type === 'scrum' ? 'sprints' : 'board'}`}
                .value=${() => form().name}
                @input=${text('name')}
            /></ui-field>
            <ui-field label="What should it show?">
              <input class="input" placeholder="Everything in this space" .value=${() => form().request} @input=${text('request')} />
              <span class="mt-1 block text-xs text-subtlest">Describe it in your own words; it's kept with the board.</span>
            </ui-field>`,
        )}
        ${when(create.error, () => html`<p class="error-text" role="alert">${() => errorMessage(create.error())}</p>`)}
      </form>
      <button slot="footer" type="button" class=${btn({ variant: 'subtle' })} data-close>Cancel</button>
      <button slot="footer" type="submit" form="new-board" class=${btn({ variant: 'primary' })} .disabled=${create.pending}>Create</button>
    </ui-modal>`;
  }
}
define('add-view-dialog', AddViewDialog);
export { AddViewDialog };
