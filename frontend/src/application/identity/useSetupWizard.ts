// The first-run setup: the admin's account, then the organization (made with
// the account in one request, then its logo), then inviting the team.
import { computed, reactive, ref } from 'vue';
import { logoProblem, setupSteps, subdomainFor } from '@/domain/identity/setup';
import { setupApi } from '@/infrastructure/api/identity/setupApi';
import { errorMessage } from '@/shared/domain/errors';
import { useSession } from './session';

type Step = (typeof setupSteps)[number]['key'];

export function useSetupWizard() {
  const session = useSession();
  const step = ref<Step>('admin');
  const form = reactive({
    display_name: '',
    email: '',
    password: '',
    confirm: '',
    organization: '',
  });
  const logo = ref<File | null>(null);
  const org = ref('');
  const busy = ref(false);
  const error = ref('');
  const subdomain = computed(() => subdomainFor(form.organization));

  function toOrg() {
    error.value = form.password !== form.confirm ? 'The passwords don’t match.' : '';
    if (!error.value) step.value = 'org';
  }
  function pickLogo(file: File | null) {
    error.value = (file && logoProblem(file)) ?? '';
    logo.value = error.value ? null : file;
  }
  async function create() {
    busy.value = true;
    error.value = '';
    try {
      org.value = await session.setUp({
        email: form.email,
        password: form.password,
        display_name: form.display_name,
        organization: form.organization,
      });
    } catch (e) {
      error.value = errorMessage(e);
      if (e instanceof Error && /password|email|display_name/.test(e.message)) step.value = 'admin';
      busy.value = false;
      return;
    }
    // The organization exists now; a logo that fails can be added in settings.
    try {
      if (logo.value) {
        await setupApi.setLogo(org.value, logo.value);
        await session.reload();
      }
    } catch (e) {
      error.value = `The organization is ready, but its logo wasn’t saved: ${errorMessage(e)}. You can add it later in settings.`;
    }
    busy.value = false;
    step.value = 'invite';
  }
  return { step, form, logo, org, subdomain, busy, error, toOrg, pickLogo, create };
}
