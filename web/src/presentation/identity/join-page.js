// @ts-check
// Where an invite link leads: sign up, log in, or join as the person signed in.
import { Component, define, html, signal, when } from '@ostack/core/reactive/index.js';
import { navigate } from '@ostack/core/router/index.js';
import { dateTime } from '@/shared/lib/format.js';
import { useSession } from '@/application/identity/session.js';
import { useJoin } from '@/application/identity/useJoin.js';
import { btn, typed } from '@ostack/ui/index.js';
import './org-logo.js';

const pitch = {
  title: 'Your team is waiting.',
  about: 'Plan and build together, with your coding agents working beside you.',
  points: [
    { icon: 'users', text: 'See who is working on what' },
    { icon: 'kanban-square', text: 'Join the spaces and boards your team uses' },
    { icon: 'bot', text: 'Connect your agent with your own token' },
  ],
};
const modes = [
  { key: 'signup', label: 'New account' },
  { key: 'login', label: 'I have an account' },
];

class JoinPage extends Component {
  static props = { token: '' };

  setup() {
    const session = useSession();
    const j = useJoin(this.props.token);
    const mode = signal('signup');
    const email = signal('');
    const password = signal('');
    const name = signal('');
    const signup = () => mode() === 'signup';
    session.load().catch(() => {});

    /** @param {string | null} org */
    const go = (org) => org && navigate(`/${org}`, { replace: true });
    /** @param {SubmitEvent} e */
    async function submit(e) {
      e.preventDefault();
      go(
        mode.peek() === 'signup'
          ? await j.signUp(email.peek(), password.peek(), name.peek())
          : await j.logIn(email.peek(), password.peek()),
      );
    }

    const broken = html`<div class="space-y-4">
      <h1 class="page-title">This invite link doesn’t work</h1>
      <p class="text-sm text-subtle">It has expired or an admin replaced it. Ask them for a new one.</p>
      <a href="/login" class="link text-sm">Go to log in</a>
    </div>`;

    const form = () => html`<form class="space-y-4" @submit=${submit}>
      <ui-segmented .options=${modes} .value=${mode} label="Account" @update=${(/** @type {CustomEvent} */ e) => mode.set(e.detail)}></ui-segmented>
      ${when(
        signup,
        () =>
          html`<ui-field label="Full name"
            ><input class="input input-lg" required autocomplete="name" .value=${name} @input=${typed(name)}
          /></ui-field>`,
      )}
      <ui-field label="Email"
        ><input type="email" class="input input-lg" required autocomplete="email" .value=${email} @input=${typed(email)}
      /></ui-field>
      <ui-field label="Password">
        <input
          type="password"
          class="input input-lg"
          required
          minlength=${() => (signup() ? 12 : null)}
          autocomplete=${() => (signup() ? 'new-password' : 'current-password')}
          .value=${password}
          @input=${typed(password)}
        />
      </ui-field>
      <button type="submit" class=${`${btn({ variant: 'primary', size: 'lg' })} w-full`} .disabled=${j.busy}>
        ${() => (signup() ? 'Create account and join' : 'Log in and join')}
      </button>
    </form>`;

    const asMe = () => html`<div class="space-y-3">
      <button
        type="button"
        class=${`${btn({ variant: 'primary', size: 'lg' })} w-full`}
        .disabled=${j.busy}
        @click=${async () => go(await j.joinAsMe())}
      >
        Join as ${() => session.me()?.user.display_name}
      </button>
      <button type="button" class=${`${btn({ variant: 'subtle' })} w-full`} @click=${() => session.logout()}>
        Use another account
      </button>
    </div>`;

    return html`<ui-onboarding .pitch=${pitch}>
      ${() => {
        if (j.link.loading()) return html`<div class="text-subtlest">Loading…</div>`;
        const link = j.link.data();
        if (!link) return broken;
        return html`<div class="mb-5 flex flex-col items-start gap-3">
            <org-logo .logo=${link.logo} size="48"></org-logo>
            <h1 class="page-title">Join ${link.name}</h1>
            <p class="text-xs text-subtlest">This link works until ${dateTime(link.expires_at)}.</p>
          </div>
          ${when(
            j.error,
            () => html`<ui-error-banner class="mb-4" @dismiss=${() => j.error.set('')}>${j.error}</ui-error-banner>`,
          )}
          ${when(() => !!session.me(), asMe, form)}`;
      }}
    </ui-onboarding>`;
  }
}
define('join-page', JoinPage);
