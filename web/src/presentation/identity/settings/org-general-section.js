// @ts-check
// The organization's name and logo.
//   <org-general-section org="acme">
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { useOrgProfile } from '@/application/identity/index.js';
import { btn, typed } from '@ostack/ui/index.js';
import '../org-logo.js';

export class OrgGeneralSection extends Component {
  static props = { org: '' };

  setup() {
    this.classList.add('mb-10', 'block');
    const p = useOrgProfile(this.props.org);
    const { name, isAdmin } = p;
    /** @param {Event} e */
    function onFile(e) {
      const input = /** @type {HTMLInputElement} */ (e.target);
      const file = input.files?.[0];
      if (file) p.uploadLogo(file);
      input.value = '';
    }
    /** @param {SubmitEvent} e */
    const submit = (e) => (e.preventDefault(), p.rename.mutate(undefined));
    const hasLogo = () => !!p.current()?.logo;

    const logo = computed(() => p.current()?.logo ?? null);
    return html`<h2 class="section-title mb-1">General</h2>
      <p class="mb-4 text-sm text-subtle">
        How the organization appears to its members. ${() => (isAdmin() ? '' : 'Only organization admins can change this.')}
      </p>
      ${when(
        p.error,
        () => html`<ui-error-banner class="mb-4" @dismiss=${() => p.error.set('')}>${p.error}</ui-error-banner>`,
      )}
      <form class="max-w-xl space-y-4" @submit=${submit}>
        <ui-field label="Name" required
          ><input
            class="input"
            required
            maxlength="80"
            .disabled=${() => !isAdmin()}
            .value=${name}
            @input=${typed(name)}
        /></ui-field>
        <ui-field label="Address" as="div"><p class="text-sm text-subtle">/${this.props.org}</p></ui-field>
        ${when(
          isAdmin,
          () =>
            html`<div class="flex gap-2">
              <button type="submit" class=${btn({ variant: 'primary' })} .disabled=${() => !p.dirty() || p.rename.pending()}>
                Save
              </button>
            </div>`,
        )}
      </form>

      <h3 class="group-title mb-1 mt-8">Logo</h3>
      <p class="mb-2 text-sm text-subtle">Shown in the top bar and on invite pages. PNG, JPEG, WebP or GIF, up to 1 MB.</p>
      <div class="flex items-center gap-3">
        <org-logo .logo=${logo} size="48"></org-logo>
        ${when(
          isAdmin,
          () => html`<label class="btn cursor-pointer" aria-disabled=${() => String(p.upload.pending())}>
              ${() => (hasLogo() ? 'Replace' : 'Upload')}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                class="sr-only"
                .disabled=${p.upload.pending}
                @change=${onFile}
              />
            </label>
            ${when(
              hasLogo,
              () =>
                html`<button
                  type="button"
                  class=${btn({ variant: 'subtle' })}
                  .disabled=${p.removeLogo.pending}
                  @click=${() => p.removeLogo.mutate(undefined)}
                >
                  Remove
                </button>`,
            )}`,
        )}
      </div>`;
  }
}
define('org-general-section', OrgGeneralSection);
