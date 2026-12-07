// @ts-check
// The welcome screen of a new install: the admin's account, the organization,
// then an invite link for the team.
import { Component, computed, define, each, html, onCleanup, signal, watch } from '@ostack/core/reactive/index.js';
import { navigate } from '@ostack/core/router/index.js';
import { setupSteps } from '@/domain/identity/setup.js';
import { isSetupNeeded, isSignedIn } from '@/application/identity/index.js';
import { useSetupWizard } from '@/application/identity/useSetupWizard.js';
import { autofocus, btn, typed } from '@ostack/ui/index.js';
import './invite-link-panel.js';

// Each step's heading beside its form, and what the light panel says about the
// tool while it is filled in.
const pitch = {
  admin: {
    heading: 'Create the admin account',
    title: 'Work, planned with your agents.',
    about:
      'ostack tracker is the task manager your coding agents use too. They pick up work, report progress and hand off over MCP, beside your team.',
    points: [
      { icon: 'bot', text: 'Claude Code and others take issues and move them along' },
      { icon: 'shield-check', text: 'Agents act with their person’s rights, and history shows both' },
    ],
  },
  org: {
    heading: 'Name your organization',
    title: 'One place for every team.',
    about: 'Spaces, boards, sprints, projects and documents, set up the simple way: fixed roles, no schemes to map.',
    points: [
      { icon: 'kanban-square', text: 'Boards and sprints for each space' },
      { icon: 'brain', text: 'Team memory agents carry from one session to the next' },
    ],
  },
  invite: {
    heading: 'Invite your team',
    title: 'Better together.',
    about: 'Share one link. Anyone who opens it in the next 24 hours joins, with no email server needed.',
    points: [
      { icon: 'link2', text: 'A new link replaces the old one, so a leaked link doesn’t last' },
      { icon: 'users', text: 'Make a new link any time in Organization settings' },
    ],
  },
};

class SetupPage extends Component {
  setup() {
    const w = useSetupWizard();
    const { form, step } = w;
    const index = computed(() => setupSteps.findIndex((s) => s.key === step()));
    const current = computed(() => pitch[step()]);

    isSetupNeeded().then((needed) => {
      if (!needed) navigate(isSignedIn() ? '/' : '/login', { replace: true });
    });

    // A preview of the picked logo, released when replaced or left.
    const preview = signal('');
    watch(w.logo, (file) => {
      if (preview.peek()) URL.revokeObjectURL(preview.peek());
      preview.set(file ? URL.createObjectURL(file) : '');
    });
    onCleanup(() => preview.peek() && URL.revokeObjectURL(preview.peek()));

    /** @param {Event} e */
    function onFile(e) {
      const input = /** @type {HTMLInputElement} */ (e.target);
      w.pickLogo(input.files?.[0] ?? null);
      input.value = '';
    }
    /** @param {() => void} fn */
    const onSubmit = (fn) => (/** @type {SubmitEvent} */ e) => (e.preventDefault(), fn());
    const lg = btn({ size: 'lg' });
    const primaryLg = btn({ variant: 'primary', size: 'lg' });

    const admin = () => html`<form class="space-y-4" @submit=${onSubmit(w.toOrg)}>
      <ui-field label="Full name" required
        ><input
          class="input input-lg"
          required
          autocomplete="name"
          .value=${form.display_name}
          @input=${typed(form.display_name)}
          ref=${autofocus}
      /></ui-field>
      <ui-field label="Email" required
        ><input
          type="email"
          class="input input-lg"
          required
          autocomplete="email"
          .value=${form.email}
          @input=${typed(form.email)}
      /></ui-field>
      <div class="grid gap-4 sm:grid-cols-2">
        <ui-field label="Password" required>
          <input
            type="password"
            class="input input-lg"
            required
            minlength="12"
            maxlength="72"
            autocomplete="new-password"
            .value=${form.password}
            @input=${typed(form.password)}
          />
        </ui-field>
        <ui-field label="Confirm password" required
          ><input
            type="password"
            class="input input-lg"
            required
            autocomplete="new-password"
            .value=${form.confirm}
            @input=${typed(form.confirm)}
        /></ui-field>
      </div>
      <p class="-mt-2 text-xs text-subtlest">At least 12 characters. You’ll own the organization.</p>
      <button type="submit" class=${`${primaryLg} w-full`}>Continue</button>
    </form>`;

    const org = () => html`<form class="space-y-4" @submit=${onSubmit(w.create)}>
      <ui-field label="Organization name" required>
        <input
          class="input input-lg"
          required
          maxlength="80"
          autocomplete="organization"
          .value=${form.organization}
          @input=${typed(form.organization)}
          ref=${autofocus}
        />
        <span class="mt-1 block text-xs text-subtlest"
          >${() =>
            form.organization().trim()
              ? `Its address will be /${w.subdomain()}`
              : 'You can rename it later in settings.'}</span
        >
      </ui-field>
      <ui-field label="Logo" as="div">
        <div class="flex items-center gap-3">
          ${() =>
            preview()
              ? html`<img
                  src=${preview()}
                  alt="Logo preview"
                  class="size-12 rounded-md border border-border object-contain"
                />`
              : html`<span
                  class="flex size-12 items-center justify-center rounded-md border border-dashed border-border text-subtlest"
                  ><ui-icon name="image-plus" size="20"></ui-icon
                ></span>`}
          <label class="btn cursor-pointer">
            ${() => (w.logo() ? 'Change' : 'Upload')}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="sr-only" @change=${onFile} />
          </label>
          ${() =>
            w.logo()
              ? html`<button type="button" class=${btn({ variant: 'subtle' })} @click=${() => w.pickLogo(null)}>
                  Remove
                </button>`
              : null}
        </div>
        <span class="mt-1 block text-xs text-subtlest">Optional. PNG, JPEG, WebP or GIF, up to 1 MB.</span>
      </ui-field>
      <div class="flex gap-2">
        <button type="button" class=${lg} .disabled=${w.busy} @click=${() => step.set('admin')}>Back</button>
        <button type="submit" class=${`${primaryLg} flex-1`} .disabled=${w.busy}>
          ${() => (w.busy() ? 'Setting up…' : 'Create organization')}
        </button>
      </div>
    </form>`;

    const invite = () => html`<div class="space-y-4">
      <invite-link-panel org=${w.org.peek()}></invite-link-panel>
      <button
        type="button"
        class=${`${primaryLg} w-full`}
        @click=${() => navigate(`/${w.org.peek()}`, { replace: true })}
      >
        Go to your workspace
      </button>
    </div>`;

    const forms = { admin, org, invite };

    return html`<ui-onboarding .pitch=${current}>
      <div class="mb-6 flex gap-1.5" role="list" aria-label="Setup steps">
        ${each(
          setupSteps,
          (s) => s.key,
          (s, i) =>
            html`<span
              role="listitem"
              class="h-1 flex-1 overflow-hidden rounded-full bg-neutral"
              aria-current=${() => (i === index() ? 'step' : null)}
              aria-label=${() => `${s.label}${i < index() ? ', done' : ''}`}
              ><span
                class="block h-full rounded-full bg-brand transition-[width] duration-500 ease-out"
                style=${() => ({ width: i <= index() ? '100%' : '0%' })}
              ></span
            ></span>`,
        )}
      </div>
      ${() => {
        const s = step();
        const i = index.peek();
        return html`<div class="step-in">
          <p class="eyebrow mb-2 text-link">Step ${i + 1} of ${setupSteps.length} · ${setupSteps[i].label}</p>
          <h1 class="page-title mb-5">${pitch[s].heading}</h1>
          ${() =>
            w.error()
              ? html`<ui-error-banner class="mb-4" @dismiss=${() => w.error.set('')}>${w.error()}</ui-error-banner>`
              : null}
          ${forms[s]()}
        </div>`;
      }}
    </ui-onboarding>`;
  }
}
define('setup-page', SetupPage);
