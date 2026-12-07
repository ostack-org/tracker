// @ts-check
// Your API tokens: what each may do, when it was last used, and revoke.
//   <token-table .tokens=${list} .busy=${pending} @revoke=${(e) => e.detail}>
import { Component, define, each, html } from '@ostack/core/reactive/index.js';
import { isExpired } from '@/domain/identity/apiTokens.js';
import { ago, shortDate } from '@/shared/lib/format.js';
import { btn } from '@ostack/ui/index.js';

class TokenTable extends Component {
  static props = { /** @type {import('@/domain/identity/apiTokens.js').ApiToken[]} */ tokens: [], busy: false };

  setup() {
    this.classList.add('block', 'overflow-x-auto');
    return html`<table class="w-full text-sm">
      <thead>
        <tr>
          <th class="table-head">Name</th>
          <th class="table-head">Scopes</th>
          <th class="table-head">Last used</th>
          <th class="table-head">Expires</th>
          <th class="table-head w-0"><span class="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        ${each(
          this.props.tokens,
          (t) => t.id,
          (t) => html`<tr class="border-b border-border">
            <td class="px-2 py-2 font-medium text-text">${t.name}</td>
            <td class="px-2 py-2">
              <div class="flex flex-wrap gap-1">
                ${t.scopes.map((s) => html`<span class="chip font-mono">${s}</span>`)}
              </div>
            </td>
            <td class="whitespace-nowrap px-2 py-2 text-subtle">${t.last_used_at ? ago(t.last_used_at) : 'Never'}</td>
            <td class="whitespace-nowrap px-2 py-2 text-subtle">
              ${isExpired(t)
                ? html`<ui-lozenge tone="danger">Expired</ui-lozenge>`
                : t.expires_at
                  ? shortDate(t.expires_at)
                  : 'Never'}
            </td>
            <td class="px-2 py-2 text-right">
              <button
                type="button"
                class=${btn({ variant: 'subtle', size: 'sm' })}
                .disabled=${this.props.busy}
                @click=${() => this.emit('revoke', t)}
              >
                Revoke
              </button>
            </td>
          </tr>`,
        )}
      </tbody>
    </table>`;
  }
}
define('token-table', TokenTable);
