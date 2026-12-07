// @ts-check
// A space's header and view tabs, around the view that is open.
import { Component, computed, define, html, signal, when } from '@ostack/core/reactive/index.js';
import { useRoute } from '@ostack/core/router/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { canEditSpace, canJoinSpace } from '@/domain/spaces/index.js';
import { useBoards } from '@/application/boards/index.js';
import { useMembership, useSpace } from '@/application/spaces/index.js';
import '@/presentation/spaces/index.js';
import { btn, menuItem } from '@ostack/ui/index.js';
import { spaceViews } from './spaceViews.js';
import './add-view-dialog.js';

/** The view stays put while switching documents. @param {import('@ostack/core/router/index.js').Route} r */
const viewKey = (r) => r.path.replace(/\/docs(\/.*)?$/, '/docs');

class SpaceLayout extends Component {
  static props = { org: '', space: '' };

  setup() {
    this.classList.add('flex', 'h-full', 'flex-col');
    const { org, space: key } = this.props;
    const route = useRoute();
    const space = useSpace(org, key);
    const { join, leave } = useMembership(org);
    const canJoin = computed(() => canJoinSpace(space.data()));
    const base = computed(() => `/${org()}/spaces/${key()}`);
    const boards = useBoards(org, key);
    const canEdit = computed(() => canEditSpace(space.data()));
    const newBoard = signal(false);
    const tabs = computed(() => spaceViews(base(), boards.data() ?? [], !!space.data()?.documents_tab, route()?.path ?? ''));
    const membershipError = computed(() => {
      const e = join.error() ?? leave.error();
      return e ? errorMessage(e) : '';
    });

    /** @param {() => void} close */
    const actions = (close) => html`<p class="px-2.5 pb-1.5 pt-1 text-xs text-subtlest">
        ${() => {
          const s = space.data();
          return `${s?.key ?? ''} · ${s?.access ?? ''} space · lead ${s?.lead?.display_name ?? 'none'}`;
        }}
      </p>
      ${menuItem(
        { href: `${base.peek()}/settings`, close: true },
        html`<ui-icon name="settings" size="16"></ui-icon> Space settings`,
      )}
      ${when(
        () => !!space.data()?.member,
        () =>
          menuItem(
            {
              onClick: () => {
                close();
                leave.mutate(key.peek());
              },
            },
            html`<ui-icon name="log-out" size="16"></ui-icon> Leave space`,
          ),
      )}`;

    const parent = computed(() => ({ label: 'Spaces', to: `/${org()}/spaces` }));
    const spaceData = computed(() => space.data() ?? null);

    return html`<header class="shrink-0 px-6 pt-5 max-sm:px-4">
        <ui-page-header .parent=${parent}>
          ${when(
            () => !!space.data(),
            () => html`<space-icon .space=${spaceData} size="24"></space-icon>`,
          )}
          <h1 class="page-title truncate">${() => space.data()?.name ?? key()}</h1>
          ${when(
            canJoin,
            () =>
              html`<button
                type="button"
                class=${btn({ size: 'sm' })}
                .disabled=${join.pending}
                @click=${() => join.mutate(key.peek())}
              >
                Join space
              </button>`,
          )}
          <ui-popover
            align="end"
            .width=${240}
            .trigger=${() =>
              html`<button type="button" class=${btn({ variant: 'subtle', icon: true })} aria-label="More actions">
                <ui-icon name="ellipsis" size="18"></ui-icon>
              </button>`}
            .content=${actions}
          ></ui-popover>
        </ui-page-header>
        ${when(membershipError, () => html`<p class="mt-2 error-text" role="alert">${membershipError}</p>`)}
        <ui-nav-tabs .tabs=${tabs} label="Views" class="mt-3">
          ${when(
            canEdit,
            () => html`<button
              type="button"
              class=${`${btn({ variant: 'subtle', icon: true })} shrink-0`}
              aria-label="Add a view"
              title="Add a view"
              @click=${() => newBoard.set(true)}
            >
              <ui-icon name="plus" size="16"></ui-icon>
            </button>`,
          )}
        </ui-nav-tabs>
      </header>
      <div class="min-h-0 flex-1">
        ${when(
          space.error,
          () => html`<p class="p-6 error-text" role="alert">${() => errorMessage(space.error())}</p>`,
          () => html`<router-outlet .key=${viewKey}></router-outlet>`,
        )}
      </div>
      ${when(
        newBoard,
        () => html`<add-view-dialog
          org=${org.peek()}
          space=${key.peek()}
          space-name=${space.data.peek()?.name ?? ''}
          ?has-documents=${!!space.data.peek()?.documents_tab}
          @close=${() => newBoard.set(false)}
        ></add-view-dialog>`,
      )}`;
  }
}
define('space-layout', SpaceLayout);
