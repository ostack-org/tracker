// @ts-check
// The organization's or space's custom fields, with the dialog to edit them.
import { Component, computed, define, each, html, signal, when } from '@ostack/core/reactive/index.js';
import { askToConfirm, btn } from '@ostack/ui/index.js';
import { draftOf } from '@/domain/issues/fieldDraft.js';
import { appliesToLabel, fieldTypeNames } from '@/domain/issues/fields.js';
import { describeScale } from '@/domain/issues/scales.js';
import { useSettings } from './context.js';
import './field-dialog.js';
import './scope-badge.js';

class CustomFieldsSection extends Component {
  setup() {
    this.classList.add('block');
    const settings = useSettings(this);
    const { config, types, canWrite, mine } = settings;
    const fields = computed(() => config.data()?.fields ?? []);
    const hasPoints = computed(() => fields().some((f) => f.name.toLowerCase() === 'story points'));
    const draft = signal(/** @type {import('@/domain/issues/fieldDraft.js').FieldDraft | null} */ (null));
    /** @param {import('@/domain/issues/types.js').Field} [f] */
    const edit = (f) => draft.set(draftOf(f, types.peek()));
    /** @param {import('@/domain/issues/types.js').Field} f */
    const subtitle = (f) =>
      [f.description || describeScale(f) || f.options.map((o) => o.name).join(', '), appliesToLabel(f, types())]
        .filter(Boolean)
        .join(' · ');
    /** @param {import('@/domain/issues/types.js').Field} f */
    async function remove(f) {
      if (
        await askToConfirm({
          title: `Delete the field “${f.name}”?`,
          message: 'Its values on every work item are deleted too.',
          action: 'Delete field',
          danger: true,
        })
      )
        settings.removeField(f.id);
    }
    const iconBtn = btn({ variant: 'subtle', icon: true, compact: true });

    return html`<section>
      <div class="mb-1 flex items-center gap-2">
        <h2 class="section-title">Custom fields</h2>
        ${when(
          canWrite,
          () => html`${when(
              () => !hasPoints(),
              () => html`<button type="button" class=${`${btn({ size: 'sm' })} ml-auto`} @click=${() => settings.addStoryPoints()}>
                <ui-icon name="plus" size="14"></ui-icon> Story points
              </button>`,
            )}
            <button
              type="button"
              class=${() => `${btn({ variant: 'primary', size: 'sm' })} ${hasPoints() ? 'ml-auto' : ''}`}
              @click=${() => edit()}
            >
              <ui-icon name="plus" size="14"></ui-icon> Add field
            </button>`,
        )}
      </div>
      <p class="mb-3 text-sm text-subtle">
        Extra details to track on work items, like story points, team or environment. Boards can show them on cards.
      </p>
      <div class="overflow-hidden rounded-lg border border-border rows">
        ${each(
          fields,
          (f) => f.id,
          (f) => html`<div class="flex min-h-11 items-center gap-3 border-b border-border px-3 py-2">
            <div class="min-w-0 flex-1">
              <div class="truncate text-sm font-medium text-text">${f.name}</div>
              ${() => (subtitle(f) ? html`<div class="truncate text-xs text-subtlest">${subtitle(f)}</div>` : null)}
            </div>
            <span class="text-xs text-subtle">${fieldTypeNames[f.type]}</span>
            <scope-badge .own=${f.space_specific}></scope-badge>
            ${when(
              () => mine(f),
              () => html`<button type="button" class=${iconBtn} aria-label=${`Edit ${f.name}`} @click=${() => edit(f)}>
                  <ui-icon name="pencil" size="14"></ui-icon></button
                ><button type="button" class=${iconBtn} aria-label=${`Delete ${f.name}`} @click=${() => remove(f)}>
                  <ui-icon name="trash2" size="14"></ui-icon>
                </button>`,
            )}
          </div>`,
        )}
        ${when(() => !fields().length, () => html`<p class="empty">No custom fields yet.</p>`)}
      </div>
      ${when(draft, () => html`<field-dialog .draft=${draft.peek()} @close=${() => draft.set(null)}></field-dialog>`)}
    </section>`;
  }
}
define('custom-fields-section', CustomFieldsSection);
