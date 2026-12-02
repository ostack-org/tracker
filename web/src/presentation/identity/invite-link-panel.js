// @ts-check
// Making, copying and revoking an organization's invite link.
//   <invite-link-panel org="acme">
import { Component, define, html, when } from '@/shared/reactive/index.js';
import { useCopyText } from '@/shared/composables/clipboard.js';
import { dateTime } from '@/shared/lib/format.js';
import { useInviteLink } from '@/application/identity/useInviteLink.js';
import { askToConfirm, btn } from '@/shared/ui/index.js';

class InviteLinkPanel extends Component {
  static props = { org: '' };

  setup() {
    this.classList.add('card', 'block');
    const { live, url, create, revoke, error } = useInviteLink(this.props.org);
    const { copied, copy } = useCopyText();
    async function regenerate() {
      if (
        !live.data.peek() ||
        (await askToConfirm({
          title: 'Make a new link?',
          message: 'The current one stops working.',
          action: 'Make a new link',
        }))
      )
        create.mutate(undefined);
    }

    const shown = () => html`<label class="field-label" for="invite-url">Invite link</label>
      <div class="flex gap-2">
        <input
          id="invite-url"
          .value=${url}
          readonly
          class="input min-w-0 flex-1 font-mono text-xs"
          @focus=${(/** @type {FocusEvent} */ e) => /** @type {HTMLInputElement} */ (e.target).select()}
        />
        <button type="button" class=${btn({ variant: 'primary' })} @click=${() => copy(url.peek())}>
          ${() =>
            copied()
              ? html`<ui-icon name="check" size="16"></ui-icon> Copied`
              : html`<ui-icon name="copy" size="16"></ui-icon> Copy`}
        </button>
      </div>
      <p class="mt-2 text-xs text-subtle">
        Anyone with this link can join as a member until ${() => dateTime(live.data()?.expires_at ?? '')}. It’s
        shown only now, so copy it before you leave.
      </p>`;

    return html`${when(
        error,
        () => html`<ui-error-banner class="mb-3" @dismiss=${() => error.set('')}>${error}</ui-error-banner>`,
      )}
      ${() => {
        if (url()) return shown();
        const l = live.data();
        return l
          ? html`<p class="text-sm text-subtle">
              ${l.created_by_name} made a link that works until ${dateTime(l.expires_at)}. Its address was shown
              once; make a new link to get one to copy.
            </p>`
          : html`<p class="text-sm text-subtle">
              There’s no live link. A new link lets anyone who opens it within 24 hours join as a member.
            </p>`;
      }}
      <div class="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          class=${() => btn({ variant: url() ? 'neutral' : 'primary' })}
          .disabled=${create.pending}
          @click=${regenerate}
        >
          <ui-icon name="link2" size="16"></ui-icon>
          ${() => (live.data() ? 'Make a new link' : 'Make an invite link')}
        </button>
        ${when(
          () => !!live.data(),
          () =>
            html`<button
              type="button"
              class=${btn({ variant: 'subtle' })}
              .disabled=${revoke.pending}
              @click=${() => revoke.mutate(undefined)}
            >
              Revoke
            </button>`,
        )}
      </div>`;
  }
}
define('invite-link-panel', InviteLinkPanel);
