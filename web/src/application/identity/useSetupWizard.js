// @ts-check
// Starting out: the account, then the organization (made with the account in
// one request, then its logo), then inviting the team. On a self-hosted
// install it is the one-time setup; where sign-up is open, anyone's sign-up.
import { computed, signal } from '@ostack/core/reactive/index.js';
import { logoProblem, subdomainFor } from '@/domain/identity/setup.js';
import { setupApi } from '@/infrastructure/api/identity/setupApi.js';
import { ApiError, errorMessage } from '@/shared/domain/errors.js';
import { useSession } from './session.js';

/** @param {() => boolean} signup whether this is open sign-up rather than setup */
export function useSetupWizard(signup) {
  const session = useSession();
  const step = signal(/** @type {import('@/domain/identity/setup.js').SetupStep} */ ('account'));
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

  // The address follows the name until the person types their own.
  const typedSubdomain = signal(/** @type {string | null} */ (null));
  const subdomain = computed(() => typedSubdomain() ?? subdomainFor(form.organization()));
  /** @param {string} value */
  const setSubdomain = (value) => typedSubdomain.set(value.toLowerCase());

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
    const input = {
      email: form.email.peek(),
      password: form.password.peek(),
      display_name: form.display_name.peek(),
      organization: form.organization.peek(),
      subdomain: subdomain.peek(),
    };
    try {
      org.set(await (signup() ? session.signUp(input) : session.setUp(input)));
    } catch (e) {
      error.set(errorMessage(e));
      // A taken address stays here to pick another; a problem with the
      // email, name or password goes back to the account.
      if (e instanceof ApiError && /password|email|display_name/.test(e.message)) step.set('account');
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
  return { step, form, logo, org, subdomain, setSubdomain, busy, error, toOrg, pickLogo, create };
}
