// @ts-check
import { Component, define, each, html, signal, when } from '@ostack/core/reactive/index.js';
import { typed } from '@ostack/ui/index.js';
import { normalizeLabel } from '@/domain/issues/labels.js';
import { useProperty } from './useProperty.js';

class LabelsProperty extends Component {
  setup() {
    this.classList.add('contents');
    const { issue, canEdit, update } = useProperty(this);
    const draft = signal('');
    const labels = () => issue().labels;
    function add() {
      const label = normalizeLabel(draft());
      draft.set('');
      if (label && !labels().includes(label)) update({ labels: [...labels(), label] });
    }

    return html`<ui-property label="Labels" value-class="py-1">
      <div class="flex flex-wrap items-center gap-1">
        ${each(
          labels,
          (l) => l,
          (l) => html`<span class="group inline-flex h-5 items-center gap-0.5 rounded-md bg-neutral px-1.5 text-xs text-text">
            ${l}${when(
              canEdit,
              () => html`<button
                type="button"
                class="hidden text-subtle group-hover:inline"
                aria-label=${`Remove ${l}`}
                @click=${() => update({ labels: labels().filter((x) => x !== l) })}
              >
                <ui-icon name="x" size="12"></ui-icon>
              </button>`,
            )}
          </span>`,
        )}
        ${when(
          canEdit,
          () => html`<input
            class="h-6 min-w-16 flex-1 rounded-md bg-transparent px-1 text-sm outline-none placeholder:text-subtle hover:bg-hover focus:bg-input"
            placeholder=${() => (labels().length ? 'Add' : 'None')}
            .value=${draft}
            @input=${typed(draft)}
            @keydown=${(/** @type {KeyboardEvent} */ e) => e.key === 'Enter' && (e.preventDefault(), add())}
            @blur=${add}
          />`,
          () => (labels().length ? null : html`<span class="text-subtle">None</span>`),
        )}
      </div>
    </ui-property>`;
  }
}
define('labels-property', LabelsProperty);
