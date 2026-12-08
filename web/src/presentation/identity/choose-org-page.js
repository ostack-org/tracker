// @ts-check
// The organizations you belong to, and making a new one. With just one, it
// goes straight there.
import { Component, computed, define, each, html, signal, when } from '@ostack/core/reactive/index.js';
import { navigate } from '@ostack/core/router/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useSession } from '@/application/identity/session.js';
import { subdomainFor, subdomainPattern } from '@/domain/identity/setup.js';
import { btn, typed } from '@ostack/ui/index.js';

class ChooseOrgPage extends Component {
  setup() {
    const session = useSession();
    const loading = signal(true);
    const error = signal('');
    const name = signal('');
    // The address follows the name until the person types their own.
    const typedSubdomain = signal(/** @type {string | null} */ (null));
    const subdomain = computed(() => typedSubdomain() ?? (name().trim() ? subdomainFor(name()) : ''));

    session
      .load()
      .then(() => {
        const orgs = session.orgs.peek();
        // Stays on "Loading…" while it moves on, rather than flashing the list.
        if (orgs.length === 1) navigate(`/${orgs[0].subdomain}`, { replace: true });
        else loading.set(false);
      })
      .catch((e) => {
        error.set(errorMessage(e));
        loading.set(false);
      });

    /** @param {SubmitEvent} e */
    async function create(e) {
      e.preventDefault();
      error.set('');
      const sub = subdomain.peek().toLowerCase();
      try {
        await session.createOrg(sub, name.peek());
        navigate(`/${sub}`);
      } catch (err) {
        error.set(errorMessage(err));
      }
    }

    return html`<div class="min-h-full bg-sunken p-4 pt-[10vh]">
      <div class="mx-auto max-w-[480px] rounded-xl bg-overlay p-8 shadow-overlay max-sm:p-5">
        <div class="mb-6 flex items-center gap-3">
          <logo-mark size="32"></logo-mark>
          <h1 class="page-title flex-1">Choose an organization</h1>
          <button type="button" class=${btn({ variant: 'subtle' })} @click=${() => session.logout()}>Log out</button>
        </div>
        ${when(
          loading,
          () => html`<div class="text-subtlest">Loading…</div>`,
          () => html`${each(
              session.orgs,
              (o) => o.subdomain,
              (o) =>
                html`<a href=${`/${o.subdomain}`} class="mb-1 flex items-center gap-3 rounded-md p-2 hover:bg-hover">
                  <ui-letter-tile seed=${o.subdomain} name=${o.name} size="32"></ui-letter-tile>
                  <div class="min-w-0 flex-1">
                    <div class="truncate font-medium text-text">${o.name}</div>
                    <div class="text-xs text-subtle">${o.subdomain} · ${o.role}</div>
                  </div>
                  <ui-icon name="chevron-right" size="16" class="text-subtle"></ui-icon>
                </a>`,
            )}
            <form class="mt-6 space-y-4 border-t border-border pt-6" @submit=${create}>
              <h2 class="section-title">Create an organization</h2>
              <ui-field label="Name"
                ><input class="input" required placeholder="Acme" .value=${name} @input=${typed(name)}
              /></ui-field>
              <ui-field label="Address"
                ><input
                  class="input"
                  required
                  pattern=${subdomainPattern}
                  placeholder="acme"
                  autocapitalize="none"
                  spellcheck="false"
                  .value=${subdomain}
                  @input=${(/** @type {Event} */ e) =>
                    typedSubdomain.set(/** @type {HTMLInputElement} */ (e.target).value.toLowerCase())}
              /></ui-field>
              ${when(error, () => html`<p class="error-text" role="alert">${error}</p>`)}
              <button type="submit" class=${btn({ variant: 'primary' })}>Create</button>
            </form>`,
        )}
      </div>
    </div>`;
  }
}
define('choose-org-page', ChooseOrgPage);
