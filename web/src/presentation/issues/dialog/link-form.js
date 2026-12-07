// @ts-check
// Adds a link: pick how it reads, then a work item by key or search.
import { Component, computed, define, each, html } from '@ostack/core/reactive/index.js';
import { autofocus, btn, typed } from '@ostack/ui/index.js';
import { useDialog } from './context.js';

class LinkForm extends Component {
  setup() {
    this.classList.add('block');
    const { work, links } = useDialog(this);
    const { adding, type, target, phrases } = links;
    const candidates = computed(() => links.candidates.data()?.filter((c) => c.key !== work.item()?.key));

    return html`<form class="mb-3 flex flex-wrap gap-2" @submit=${(/** @type {SubmitEvent} */ e) => (e.preventDefault(), links.add.mutate(undefined))}>
      <select class="input w-44" @change=${typed(type)}>
        ${each(
          phrases,
          (p) => p,
          (p) => html`<option value=${p} ?selected=${() => type() === p}>${p}</option>`,
        )}
      </select>
      <input
        class="input min-w-48 flex-1"
        list="link-candidates"
        placeholder="Search or type a key, e.g. PAY-12"
        required
        .value=${target}
        @input=${typed(target)}
        ref=${autofocus}
      />
      <datalist id="link-candidates">
        ${each(
          candidates,
          (c) => c.key,
          (c) => html`<option value=${c.key}>${c.title}</option>`,
        )}
      </datalist>
      <button type="submit" class=${btn({ variant: 'primary' })} .disabled=${links.add.pending}>Link</button>
      <button type="button" class=${btn({ variant: 'subtle' })} @click=${() => adding.set(false)}>Cancel</button>
    </form>`;
  }
}
define('link-form', LinkForm);
