// @ts-check
// The work item view: a large dialog with the content on the left and the
// status and details on the right. Add it to show it; it emits close after its
// leave transition. The .planning render function adds properties that other
// contexts own, and .agent adds who else is working on the item. Both are
// called inside the details, so they may read signals.
//   <issue-dialog org="acme" issue-key="PAY-1" .planning=${(p) => …} @close=${…}>
import { Component, define, html, when } from '@ostack/core/reactive/index.js';
import { useCollapse } from '@/shared/composables/collapse.js';
import { useIssueLink } from '@/shared/composables/issueLink.js';
import { openDialog } from '@ostack/ui/overlay/dialog.js';
import { useChildItems } from '@/application/issues/useChildItems.js';
import { useItemLinks } from '@/application/issues/useItemLinks.js';
import { useWorkItem } from '@/application/issues/useWorkItem.js';
import '@ostack/ui/index.js';
import './issue-activity.js';
import './issue-children.js';
import './issue-description.js';
import './issue-header.js';
import './issue-links.js';
import './issue-sidebar.js';
import './issue-title.js';
import './issue-toolbar.js';

export class IssueDialog extends Component {
  static props = {
    org: '',
    issueKey: '',
    /** @type {((props: import('./context.js').PlanningSlotProps) => unknown) | null} */
    planning: null,
    /** @type {((props: import('./context.js').ItemSlotProps) => unknown) | null} */
    agent: null,
  };

  /** @type {import('./context.js').DialogContext | undefined} */
  context;

  setup() {
    const { org, issueKey } = this.props;
    const work = useWorkItem(org, issueKey);
    const children = useChildItems(work);
    const links = useItemLinks(work);
    const sections = useCollapse({ description: true, children: true, links: true, details: true });
    const { swapIssue } = useIssueLink();
    const issue = work.queries.issue;
    this.context = {
      work,
      children,
      links,
      sections,
      addChild: () => {
        sections.set('children', true);
        children.start();
      },
      addLink: () => {
        sections.set('links', true);
        links.adding.set(true);
      },
      goTo: swapIssue,
      planning: this.props.planning,
      agent: this.props.agent,
      issue: () => /** @type {import('@/domain/issues/types.js').Issue} */ (work.item()),
    };

    /** @type {() => Promise<void>} */
    let close = async () => {};
    /** @param {HTMLDialogElement} dialog */
    const opened = (dialog) => {
      close = openDialog(this, dialog);
    };
    /** @param {MouseEvent} e */
    const outside = (e) => {
      if (e.target === e.currentTarget) close();
    };
    const label = () => (work.item() ? `${work.item()?.key} ${work.item()?.title}` : issueKey());

    return html`<dialog
      class="modal modal-issue relative"
      aria-label=${label}
      ref=${opened}
      @mousedown=${outside}
    >
      <!-- The side column's darker strip runs the full height, behind the header too. -->
      ${when(
        work.item,
        () => html`<div
          class="pointer-events-none absolute inset-y-0 right-0 w-[380px] border-l border-border bg-overlay max-md:hidden"
        ></div>`,
      )}
      <issue-header issue-key=${issueKey} @close=${() => close()}></issue-header>
      ${() => {
        if (issue.loading()) return html`<div class="p-6 text-subtlest">Loading…</div>`;
        if (issue.error()) return html`<div class="error-text p-6" role="alert">${() => issue.error()?.message}</div>`;
        return null;
      }}
      ${when(
        work.item,
        // Recreated for each item, so no draft or pending edit carries over.
        () => this.#body(work),
      )}
    </dialog>`;
  }

  /** @param {import('@/application/issues/useWorkItem.js').WorkItemContext} work */
  #body(work) {
    return html`<div class="relative flex min-h-0 flex-1 max-md:flex-col max-md:overflow-y-auto">
      <section class="min-w-0 flex-1 overflow-y-auto px-6 pb-10 max-md:overflow-visible max-sm:px-4">
        ${when(
          work.error,
          () => html`<ui-error-banner class="mb-3" @dismiss=${() => work.error.set('')}>${work.error}</ui-error-banner>`,
        )}
        <issue-title></issue-title>
        <issue-toolbar></issue-toolbar>
        <issue-description></issue-description>
        <issue-children></issue-children>
        <issue-links></issue-links>
        <issue-activity></issue-activity>
      </section>
      <issue-sidebar></issue-sidebar>
    </div>`;
  }
}
define('issue-dialog', IssueDialog);
