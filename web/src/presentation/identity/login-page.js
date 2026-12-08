// @ts-check
// Logging in, or creating an account. Where sign-up is open, that is getting
// started (/start) with an organization of one's own; otherwise an account
// joins through an invite.
import { Component, define, html, signal, when } from '@ostack/core/reactive/index.js';
import { navigate, useRoute } from '@ostack/core/router/index.js';
import { ApiError, errorMessage } from '@/shared/domain/errors.js';
import { isSignupOpen, useSession } from '@/application/identity/index.js';
import { autofocus, btn, typed } from '@ostack/ui/index.js';

const pitch = {
  title: 'Welcome back.',
  about: 'Your team and its coding agents pick up where they left off.',
  points: [
    { icon: 'kanban-square', text: 'Spaces, boards, sprints and projects' },
    { icon: 'bot', text: 'Agents take issues and report progress over MCP' },
    { icon: 'brain', text: 'Decisions and lessons remembered across sessions' },
  ],
};

class LoginPage extends Component {
  setup() {
    const session = useSession();
    const route = useRoute();
    const mode = signal(/** @type {'login' | 'register'} */ ('login'));
    const email = signal('');
    const password = signal('');
    const name = signal('');
    const error = signal('');
    const busy = signal(false);
    const login = () => mode() === 'login';
    const signupOpen = signal(false);
    isSignupOpen().then((open) => signupOpen.set(open));

    /** @param {unknown} e */
    const reason = (e) =>
      e instanceof ApiError && e.status === 403 && !login()
        ? 'Registration is closed. Ask an admin for an invite.'
        : errorMessage(e);

    /** @param {SubmitEvent} e */
    async function submit(e) {
      e.preventDefault();
      busy.set(true);
      error.set('');
      try {
        if (mode.peek() === 'login') await session.login(email.peek(), password.peek());
        else await session.register(email.peek(), password.peek(), name.peek());
        const next = route.peek()?.query.next;
        navigate(next?.startsWith('/') ? next : '/', { replace: true });
      } catch (err) {
        error.set(reason(err));
      } finally {
        busy.set(false);
      }
    }

    return html`<ui-onboarding .pitch=${pitch}>
      <form @submit=${submit}>
        <h1 class="page-title mb-5">${() => (login() ? 'Log in' : 'Create your account')}</h1>
        <div class="space-y-4">
          ${when(
            () => !login(),
            () =>
              html`<ui-field label="Full name"
                ><input class="input input-lg" required autocomplete="name" .value=${name} @input=${typed(name)}
              /></ui-field>`,
          )}
          <ui-field label="Email"
            ><input
              type="email"
              class="input input-lg"
              required
              autocomplete="email"
              placeholder="Enter your email"
              .value=${email}
              @input=${typed(email)}
              ref=${autofocus}
          /></ui-field>
          <ui-field label="Password">
            <input
              type="password"
              class="input input-lg"
              required
              minlength=${() => (login() ? null : 12)}
              autocomplete=${() => (login() ? 'current-password' : 'new-password')}
              placeholder="Enter password"
              .value=${password}
              @input=${typed(password)}
            />
          </ui-field>
          ${when(error, () => html`<p class="error-text" role="alert">${error}</p>`)}
          <button type="submit" class=${`${btn({ variant: 'primary', size: 'lg' })} w-full`} .disabled=${busy}>
            ${() => (login() ? 'Log in' : 'Sign up')}
          </button>
        </div>
        <div class="mt-6 border-t border-border pt-4 text-sm">
          ${() =>
            signupOpen()
              ? html`New here? <a href="/start" class="link">Get started</a>`
              : html`<button type="button" class="link" @click=${() => mode.set(login() ? 'register' : 'login')}>
                  ${() => (login() ? 'Create an account' : 'Already have an account? Log in')}
                </button>`}
        </div>
      </form>
    </ui-onboarding>`;
  }
}
define('login-page', LoginPage);
