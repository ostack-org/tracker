// @ts-check
// Breadcrumb and actions: watch, share, more, close.
import { Component, computed, define, html, when } from '@/shared/reactive/index.js';
import { askToConfirm, btn, menuItem } from '@/shared/ui/index.js';
import { useCopyLink } from '@/shared/composables/clipboard.js';
import { deleteIssue } from '@/application/issues/commands.js';
import '../marks/type-icon.js';
import { useDialog } from './context.js';

class IssueHeader extends Component {
  static props = { issueKey: '' };

  setup() {
    this.classList.add('block', 'relative');
    const { work, goTo } = useDialog(this);
    const i = work.item;
    const { copied, copy } = useCopyLink();
    const close = () => this.emit('close');
    const remove = work.command(() => deleteIssue(work.org(), work.key()).then(close));
    async function confirmDelete() {
      if (await askToConfirm({ title: `Delete ${work.key()}?`, message: 'This cannot be undone.', action: 'Delete', danger: true }))
        remove.mutate(undefined);
    }
    const subtle = btn({ variant: 'subtle', icon: true });
    const parent = computed(() => i()?.parent ?? null);
    const watching = computed(() => !!i()?.watching);

    /** @param {() => void} done */
    const more = (done) => html`${menuItem(
        { onClick: () => (done(), copy()) },
        html`<ui-icon name="link2" size="16"></ui-icon> Copy link`,
      )}
      ${when(work.canEdit, () =>
        menuItem(
          { danger: true, onClick: () => (done(), confirmDelete()) },
          html`<ui-icon name="trash2" size="16"></ui-icon> Delete`,
        ),
      )}`;

    return html`<header class="relative flex h-14 shrink-0 items-center gap-2 px-6 max-sm:px-4">
      <nav class="flex min-w-0 items-center gap-1.5 text-sm text-subtle" aria-label="Breadcrumb">
        ${when(
          parent,
          () => html`<type-icon type=${() => parent()?.type ?? 'Epic'}></type-icon>
            <button type="button" class="key truncate text-xs hover:underline" @click=${() => goTo(/** @type {{ key: string }} */ (parent()).key)}>
              ${() => parent()?.key}
            </button>
            <span>/</span>`,
        )}
        ${when(i, () => html`<type-icon type=${() => i()?.type.name ?? ''}></type-icon>`)}
        <span class="key text-xs text-subtle">${this.props.issueKey}</span>
      </nav>
      <div class="ml-auto flex items-center gap-1">
        ${when(
          i,
          () => html`<button
              type="button"
              class=${() => `${btn({ variant: 'subtle', selected: watching() })} px-2`}
              title=${() => (watching() ? 'Stop watching' : 'Start watching')}
              @click=${() => work.watch.mutate(undefined)}
            >
              <ui-icon name="eye" size="16"></ui-icon> ${() => i()?.watchers}
            </button>
            <button
              type="button"
              class=${subtle}
              title=${() => (copied() ? 'Link copied' : 'Copy link')}
              aria-label="Copy link"
              @click=${copy}
            >
              <ui-icon name="share2" size="16"></ui-icon>
            </button>
            <ui-popover
              align="end"
              width="200"
              .trigger=${() => html`<button type="button" class=${subtle} aria-label="More actions">
                <ui-icon name="ellipsis" size="16"></ui-icon>
              </button>`}
              .content=${more}
            ></ui-popover>`,
        )}
        <button type="button" class=${subtle} aria-label="Close" @click=${close}>
          <ui-icon name="x" size="18"></ui-icon>
        </button>
      </div>
    </header>`;
  }
}
define('issue-header', IssueHeader);
