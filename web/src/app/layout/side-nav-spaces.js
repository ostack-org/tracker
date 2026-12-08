// @ts-check
// The foldable list of the spaces you belong to (and the one open), each with
// its views, and the active sprint and backlog of any board with a sprint
// running. Emits new-space.
//   <side-nav-spaces org="acme">
import { Component, computed, define, each, html, signal, when } from '@ostack/core/reactive/index.js';
import { useRoute } from '@ostack/core/router/index.js';
import { useSpaces } from '@/application/spaces/index.js';
import { useBoards } from '@/application/boards/index.js';
import { runningSprintBoards } from '@/domain/boards/index.js';
import '@/presentation/spaces/index.js';
import { btn } from '@ostack/ui/index.js';
import { sideNavLink } from './side-nav-link.js';

/** @typedef {import('@/domain/spaces/types.js').Space} Space */

class SideNavSpaces extends Component {
  static props = { org: '' };

  setup() {
    this.classList.add('contents');
    const org = this.props.org;
    const route = useRoute();
    const spaces = useSpaces(org);
    const boards = useBoards(org);
    const open = signal(true);
    const expanded = signal(/** @type {Record<string, boolean>} */ ({}));
    const current = () => route()?.params.space;
    const yours = computed(() => (spaces.data() ?? []).filter((s) => s.member || s.key === current()));
    /** @param {string} key */
    const isOpen = (key) => expanded()[key] ?? current() === key;
    const toggle = () => open.update((v) => !v);
    const small = btn({ variant: 'subtle', size: 'sm', icon: true });
    const chevron = (/** @type {boolean} */ on) =>
      html`<ui-icon name=${on ? 'chevron-down' : 'chevron-right'} size="16"></ui-icon>`;

    /** @param {string} key @param {string} base */
    const sprintLinks = (key, base) => {
      const running = computed(() => runningSprintBoards(boards.data() ?? [], key));
      // With more than one board running a sprint, each link names its board.
      const of = (/** @type {string} */ name) => () => (running().length > 1 ? ` · ${name}` : '');
      return each(
        running,
        (b) => b.id,
        (b) => html`${sideNavLink(
          { to: `${base}/boards/${b.id}`, exact: true, class: 'py-1' },
          html`<ui-icon name="square-kanban" size="16"></ui-icon><span class="truncate">Active sprint${of(b.name)}</span>`,
        )}${sideNavLink(
          { to: `${base}/boards/${b.id}/backlog`, exact: true, class: 'py-1' },
          html`<ui-icon name="list-todo" size="16"></ui-icon><span class="truncate">Backlog${of(b.name)}</span>`,
        )}`,
      );
    };

    /** @param {Space} s */
    const space = (s) => {
      const base = `/${org.peek()}/spaces/${s.key}`;
      return html`<div class="group flex items-center">
          ${sideNavLink(
            { to: base, exact: true, class: 'flex-1 py-1' },
            html`<space-icon .space=${s} size="20"></space-icon><span class="truncate">${s.name}</span>`,
          )}
          <button
            type="button"
            class=${`${small} text-subtlest`}
            aria-label=${() => (isOpen(s.key) ? 'Collapse' : 'Expand')}
            aria-expanded=${() => String(isOpen(s.key))}
            @click=${() => expanded.update((e) => ({ ...e, [s.key]: !isOpen(s.key) }))}
          >
            ${() => chevron(isOpen(s.key))}
          </button>
        </div>
        ${when(
          () => isOpen(s.key),
          () => html`<div class="ml-4 border-l border-border pl-2">
            ${sideNavLink(
              { to: `${base}/list`, class: 'py-1' },
              html`<ui-icon name="list" size="16"></ui-icon><span>List</span>`,
            )}
            ${sprintLinks(s.key, base)}
            ${s.documents_tab
              ? sideNavLink(
                  { to: `${base}/docs`, class: 'py-1' },
                  html`<ui-icon name="file-text" size="16"></ui-icon><span>Documents</span>`,
                )
              : null}
          </div>`,
        )}`;
    };

    return html`<div class="group mt-1 flex items-center">
        <button type="button" class="nav-item flex-1" aria-expanded=${() => String(open())} @click=${toggle}>
          <ui-icon name="layout-grid" size="18"></ui-icon> <span class="flex-1 text-left">Spaces</span>
        </button>
        <button
          type="button"
          class=${`${small} text-subtlest opacity-0 focus:opacity-100 group-hover:opacity-100`}
          aria-label="Create space"
          title="Create space"
          @click=${() => this.emit('new-space')}
        >
          <ui-icon name="plus" size="16"></ui-icon>
        </button>
        <button
          type="button"
          class=${`${small} text-subtlest`}
          aria-expanded=${() => String(open())}
          aria-label=${() => (open() ? 'Collapse spaces' : 'Expand spaces')}
          @click=${toggle}
        >
          ${() => chevron(open())}
        </button>
      </div>
      ${when(
        open,
        () => html`<div class="ml-3">
          <div class="px-3 pb-1 pt-3 text-xs font-semibold text-subtlest">Your spaces</div>
          ${when(
            () => !!spaces.data() && !yours().length,
            () => html`<p class="px-3 py-1 text-xs text-subtlest">Join a space to keep it here.</p>`,
          )}
          ${each(yours, (s) => s.key, space)}
          ${sideNavLink({ to: `/${org.peek()}/spaces`, exact: true, class: 'mt-1' }, html`<span class="w-5"></span> Browse spaces`)}
        </div>`,
      )}`;
  }
}
define('side-nav-spaces', SideNavSpaces);
