// @ts-check
// The frame around an organization's pages: navigation, live updates and the
// create-space dialog. The open work item (?issue=KEY) is shown here too.
import { Component, computed, define, html, signal, when } from '@ostack/core/reactive/index.js';
import { useOrgRole, useSession } from '@/application/identity/index.js';
import { useLiveUpdates } from '@/application/issues/index.js';
import '@/presentation/agents/index.js';
import '@/presentation/issues/index.js';
import '@/presentation/projects/index.js';
import '@/presentation/spaces/index.js';
import { useIssueLink } from '@/shared/composables/issueLink.js';
import { useRoute } from '@ostack/core/router/index.js';
import { useSidebar } from './useSidebar.js';
import './side-nav.js';
import './top-nav.js';

/** @param {import('@ostack/core/router/index.js').Route} r */
const viewKey = (r) => (r.params.space ? `space:${r.params.space}` : r.path);

/** The dialog's slots: what other contexts add to a work item's details. */
const agentSlot = (/** @type {string} */ org) => ({ issueKey }) =>
  html`<agent-run-properties org=${org} issue-key=${issueKey}></agent-run-properties>`;
const planningSlot = (/** @type {string} */ org) => (/** @type {import('@/presentation/issues/dialog/context.js').PlanningSlotProps} */ p) =>
  html`<issue-planning-fields org=${org} .issue=${p.issue} .canEdit=${p.canEdit} .update=${p.update}></issue-planning-fields>`;

class AppShell extends Component {
  static props = { org: '' };

  setup() {
    this.classList.add('flex', 'h-full', 'flex-col');
    const org = this.props.org;
    const session = useSession();
    session.load();
    const { current } = useOrgRole(org);
    useLiveUpdates(org);
    const sidebar = useSidebar();
    const newSpace = signal(false);
    // The open work item lives in the page's ?issue= query, over any page.
    const route = useRoute();
    const openKey = computed(() => String(route()?.query.issue ?? ''));
    const { closeIssue } = useIssueLink();

    const orgName = computed(() => current()?.name ?? org());
    const orgLogo = computed(() => current()?.logo ?? null);

    /** Lets a keyboard user past the navigation straight to the page. @param {Event} e */
    const skip = (e) => {
      e.preventDefault();
      const main = document.querySelector('main');
      main?.setAttribute('tabindex', '-1');
      main?.focus();
    };

    return html`<a href="#main" class="skip-link" @click=${skip}>Skip to content</a>
      <top-nav
        org=${org}
        .orgName=${orgName}
        .orgLogo=${orgLogo}
        @toggle-sidebar=${() => sidebar.update((v) => !v)}
      ></top-nav>
      <div class="flex min-h-0 flex-1">
        ${when(
          sidebar,
          () =>
            html`<side-nav
              org=${org.peek()}
              class="max-md:fixed max-md:inset-y-0 max-md:top-14 max-md:z-30 max-md:shadow-overlay"
              @new-space=${() => newSpace.set(true)}
            ></side-nav>`,
        )}
        <main class="min-w-0 flex-1 overflow-auto"><router-outlet .key=${viewKey}></router-outlet></main>
      </div>
      ${when(
        openKey,
        () => html`<issue-dialog
          org=${org.peek()}
          issue-key=${openKey}
          .agent=${agentSlot(org.peek())}
          .planning=${planningSlot(org.peek())}
          @close=${closeIssue}
        ></issue-dialog>`,
      )}
      ${when(
        newSpace,
        () => html`<create-space-dialog org=${org.peek()} @close=${() => newSpace.set(false)}></create-space-dialog>`,
      )}`;
  }
}
define('app-shell', AppShell);
