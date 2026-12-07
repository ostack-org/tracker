// @ts-check
// Your settings in this organization: API tokens for the command line and
// agents, and how to connect Claude Code with one.
import { Component, computed, define, html, signal, when } from '@ostack/core/reactive/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useApiTokens, useSession } from '@/application/identity/index.js';
import { askToConfirm, btn } from '@ostack/ui/index.js';
import './claude-setup.js';
import './create-token-dialog.js';
import './token-table.js';

class AccountSettingsPage extends Component {
  static props = { org: '' };

  setup() {
    this.classList.add('block');
    const org = this.props.org;
    const session = useSession();
    const { list, tokens, create, revoke, created, error } = useApiTokens(org);
    const creating = signal(false);

    /** @param {CustomEvent<import('@/domain/identity/apiTokens.js').NewApiToken>} e */
    async function submit(e) {
      if (await create.mutate(e.detail)) creating.set(false);
    }
    /** @param {CustomEvent<import('@/domain/identity/apiTokens.js').ApiToken>} e */
    async function confirmRevoke(e) {
      const t = e.detail;
      if (
        await askToConfirm({
          title: `Revoke “${t.name}”?`,
          message: 'Anything using it stops working right away.',
          action: 'Revoke',
          danger: true,
        })
      )
        revoke.mutate(t.id);
    }

    const tokenList = () => {
      if (list.loading()) return html`<p class="text-sm text-subtlest">Loading…</p>`;
      if (list.error()) return html`<p class="error-text" role="alert">${errorMessage(list.error())}</p>`;
      if (!tokens().length)
        return html`<p class="text-sm text-subtlest">No tokens yet. Create one to connect Claude Code.</p>`;
      return html`<token-table .tokens=${tokens} .busy=${revoke.pending} @revoke=${confirmRevoke}></token-table>`;
    };

    const createdToken = computed(() => created()?.token ?? null);

    return html`<div class="page mx-auto w-full max-w-3xl space-y-8">
      <header class="flex items-center gap-4">
        <ui-avatar .person=${session.person} size="48"></ui-avatar>
        <div class="min-w-0">
          <h1 class="page-title truncate">${() => session.me()?.user.display_name}</h1>
          <p class="truncate text-sm text-subtle">${() => session.me()?.user.email}</p>
        </div>
      </header>

      <section class="space-y-3">
        <div class="flex items-center gap-3">
          <div>
            <h2 class="section-title">API tokens</h2>
            <p class="text-sm text-subtle">
              Let the <code class="font-mono text-xs">tm</code> command line and coding agents act as you in
              <strong>${org}</strong>, limited to the scopes you pick.
            </p>
          </div>
          <button type="button" class=${`${btn({ variant: 'primary' })} ml-auto shrink-0`} @click=${() => creating.set(true)}>
            <ui-icon name="plus" size="16"></ui-icon> Create token
          </button>
        </div>

        ${() => {
          const c = created();
          return c
            ? html`<div class="space-y-2 rounded-lg border border-brand bg-surface p-4">
                <p class="flex items-center gap-2 text-sm font-semibold text-text">
                  <ui-icon name="key-round" size="16"></ui-icon> “${c.name}” is ready
                </p>
                <p class="text-sm text-subtle">
                  Copy it now: it won't be shown again. The instructions below already include it.
                </p>
                <ui-code-block .code=${c.token}></ui-code-block>
                <button type="button" class=${btn({ variant: 'subtle', size: 'sm' })} @click=${() => created.set(null)}>
                  I've saved it
                </button>
              </div>`
            : null;
        }}
        ${when(
          () => !!error() && !creating(),
          () => html`<p class="error-text" role="alert">${error}</p>`,
        )}
        ${tokenList}
      </section>

      <section class="space-y-3">
        <div>
          <h2 class="section-title">Connect Claude Code</h2>
          <p class="text-sm text-subtle">
            Claude Code can then find, create, plan and move your work items through ostack tracker's MCP server, with
            exactly the access your token has.
          </p>
        </div>
        <claude-setup org=${org} .token=${createdToken}></claude-setup>
      </section>

      ${when(
        creating,
        () =>
          html`<create-token-dialog
            .busy=${create.pending}
            .error=${error}
            @create=${submit}
            @close=${() => creating.set(false)}
          ></create-token-dialog>`,
      )}
    </div>`;
  }
}
define('account-settings-page', AccountSettingsPage);
