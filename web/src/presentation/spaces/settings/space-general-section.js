// @ts-check
// A space's name, key, description, access and lead.
//   <space-general-section org="acme" space="PAY">
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { navigate } from '@ostack/core/router/index.js';
import { accessOptions } from '@/domain/spaces/index.js';
import { useSpaceSettings } from '@/application/spaces/index.js';
import '@/presentation/identity/index.js';
import { askToConfirm, btn } from '@ostack/ui/index.js';

export class SpaceGeneralSection extends Component {
  static props = { org: '', space: '' };

  setup() {
    this.classList.add('mb-10', 'block');
    const org = this.props.org;
    const s = useSpaceSettings(org, this.props.space, (renamed) =>
      navigate(`/${org.peek()}/spaces/${renamed.key}/settings`, { replace: true }),
    );
    const { form, canAdmin } = s;
    const locked = () => !canAdmin();
    const space = () => s.space.data();
    const archived = () => !!space()?.archived_at;
    /** @param {'name' | 'key' | 'description'} field */
    const bind = (field) => (/** @type {Event} */ e) =>
      s.set(field, /** @type {HTMLInputElement} */ (e.target).value);

    async function toggleArchive() {
      const was = archived();
      if (
        was ||
        (await askToConfirm({
          title: 'Archive this space?',
          message: 'Its work stays readable, but nobody can change it until restored.',
          action: 'Archive',
        }))
      )
        s.archive.mutate(!was);
    }
    /** @param {SubmitEvent} e */
    const submit = (e) => (e.preventDefault(), s.save());

    const body = () => html`<h2 class="section-title mb-1">General</h2>
      <p class="mb-4 text-sm text-subtle">
        What the space is called and who can see its work. ${() => (canAdmin() ? '' : 'Only space admins can change these.')}
      </p>
      ${when(s.error, () => html`<ui-error-banner class="mb-4" @dismiss=${s.clearError}>${s.error}</ui-error-banner>`)}

      <form class="max-w-xl space-y-4" @submit=${submit}>
        <ui-field label="Name" required
          ><input
            class="input"
            required
            maxlength="80"
            .disabled=${locked}
            .value=${() => form().name}
            @input=${bind('name')}
        /></ui-field>
        <ui-field label="Key" required>
          <input
            class="input uppercase"
            required
            pattern="[A-Za-z][A-Za-z0-9_]{1,9}"
            maxlength="10"
            .disabled=${locked}
            .value=${() => form().key}
            @input=${bind('key')}
          />
          <span class="mt-1 block text-xs text-subtlest">Prefixes work item keys. Old keys keep working after a change.</span>
        </ui-field>
        <ui-field label="Description">
          <textarea
            class="input"
            rows="3"
            .disabled=${locked}
            .value=${() => form().description}
            @input=${bind('description')}
          ></textarea>
        </ui-field>
        <ui-field label="Access" as="div">
          <div class="space-y-1.5" role="radiogroup" aria-label="Access">
            ${accessOptions.map(
              (o) => html`<label
                class=${() =>
                  [
                    'flex items-start gap-2.5 rounded-md border border-border px-3 py-2',
                    form().access === o.value && 'border-focus bg-selected',
                    canAdmin() && 'cursor-pointer hover:bg-hover',
                  ]
                    .filter(Boolean)
                    .join(' ')}
              >
                <input
                  type="radio"
                  name="access"
                  value=${o.value}
                  class="mt-1"
                  .checked=${() => form().access === o.value}
                  .disabled=${locked}
                  @change=${() => s.set('access', o.value)}
                />
                <span
                  ><span class="block text-sm font-medium text-text">${o.label}</span
                  ><span class="block text-xs text-subtle">${o.about}</span></span
                >
              </label>`,
            )}
          </div>
        </ui-field>
        ${when(
          canAdmin,
          () => html`<div class="flex gap-2">
            <button type="submit" class=${btn({ variant: 'primary' })} .disabled=${() => !s.dirty() || s.saving()}>
              Save
            </button>
            ${when(
              s.dirty,
              () => html`<button type="button" class=${btn({ variant: 'subtle' })} @click=${s.discard}>Discard</button>`,
            )}
          </div>`,
        )}
      </form>

      <h3 class="group-title mb-1 mt-8">Lead</h3>
      <p class="mb-2 text-sm text-subtle">The person to ask about the space. The lead can always edit its work.</p>
      <user-picker
        org=${org.peek()}
        .current=${lead}
        .allowNone=${false}
        .disabled=${locked}
        @pick=${(/** @type {CustomEvent<string | null>} */ e) => s.setLead(e.detail)}
      >
        <button type="button" class="field-button max-w-xs" .disabled=${locked}>
          <ui-avatar .person=${lead}></ui-avatar>
          ${() => space()?.lead?.display_name ?? 'No lead'}
        </button>
      </user-picker>

      ${when(
        canAdmin,
        () => html`<h3 class="group-title mb-1 mt-8">${() => (archived() ? 'Restore' : 'Archive')}</h3>
          <p class="mb-2 text-sm text-subtle">
            ${() =>
              archived()
                ? 'This space is archived and read-only.'
                : 'An archived space is read-only and leaves the spaces list.'}
          </p>
          <button
            type="button"
            class=${() => btn({ variant: archived() ? 'neutral' : 'danger' })}
            .disabled=${s.archive.pending}
            @click=${toggleArchive}
          >
            ${() => (archived() ? 'Restore space' : 'Archive space')}
          </button>`,
      )}`;

    const lead = computed(() => space()?.lead ?? null);
    return html`${when(() => !!space(), body)}`;
  }
}
define('space-general-section', SpaceGeneralSection);
