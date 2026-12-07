// @ts-check
// The first-run setup: the admin's account, then the organization (made with
// the account in one request, then its logo), then inviting the team.
import { computed, signal } from '@ostack/core/reactive/index.js';
import { logoProblem, subdomainFor } from '@/domain/identity/setup.js';
import { setupApi } from '@/infrastructure/api/identity/setupApi.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useSession } from './session.js';

export function useSetupWizard() {
  const session = useSession();
  const step = signal(/** @type {import('@/domain/identity/setup.js').SetupStep} */ ('admin'));
  const form = {
    display_name: signal(''),
    email: signal(''),
    password: signal(''),
    confirm: signal(''),
    organization: signal(''),
  };
  const logo = signal(/** @type {File | null} */ (null));
  const org = signal('');
  const busy = signal(false);
  const error = signal('');
  const subdomain = computed(() => subdomainFor(form.organization()));

  function toOrg() {
    error.set(form.password.peek() !== form.confirm.peek() ? 'The passwords don’t match.' : '');
    if (!error.peek()) step.set('org');
  }
  /** @param {File | null} file */
  function pickLogo(file) {
    error.set((file && logoProblem(file)) ?? '');
    logo.set(error.peek() ? null : file);
  }
  async function create() {
    busy.set(true);
    error.set('');
    try {
      org.set(
        await session.setUp({
          email: form.email.peek(),
          password: form.password.peek(),
          display_name: form.display_name.peek(),
          organization: form.organization.peek(),
        }),
      );
    } catch (e) {
      error.set(errorMessage(e));
      if (e instanceof Error && /password|email|display_name/.test(e.message)) step.set('admin');
      busy.set(false);
      return;
    }
    // The organization exists now; a logo that fails can be added in settings.
    const file = logo.peek();
    try {
      if (file) {
        await setupApi.setLogo(org.peek(), file);
        await session.reload();
      }
    } catch (e) {
      error.set(
        `The organization is ready, but its logo wasn’t saved: ${errorMessage(e)}. You can add it later in settings.`,
      );
    }
    busy.set(false);
    step.set('invite');
  }
  return { step, form, logo, org, subdomain, busy, error, toOrg, pickLogo, create };
}
