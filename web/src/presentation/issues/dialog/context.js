// @ts-check
// What the parts of the open work item dialog share. The dialog holds the
// context; each part finds it through the dialog element around it.

/**
 * What the `planning` slot gets: a context adding its own properties to the dialog.
 * @typedef {{ issue: import('@/domain/issues/types.js').Issue, canEdit: boolean, update: (changes: Record<string, unknown>) => void }} PlanningSlotProps
 * What the `agent` slot gets.
 * @typedef {{ issueKey: string }} ItemSlotProps
 *
 * @typedef {object} DialogContext
 * @property {import('@/application/issues/useWorkItem.js').WorkItemContext} work
 * @property {ReturnType<typeof import('@/application/issues/useChildItems.js').useChildItems>} children
 * @property {ReturnType<typeof import('@/application/issues/useItemLinks.js').useItemLinks>} links
 * @property {ReturnType<typeof import('@/shared/composables/collapse.js').useCollapse<'description' | 'children' | 'links' | 'details'>>} sections which sections are unfolded
 * @property {() => void} addChild
 * @property {() => void} addLink
 * @property {(key: string) => void} goTo
 * @property {() => ((props: PlanningSlotProps) => unknown) | null} planning
 * @property {() => ((props: ItemSlotProps) => unknown) | null} agent
 * @property {() => import('@/domain/issues/types.js').Issue} issue the open item; only read where it is loaded
 */

/**
 * The context of the dialog around an element.
 * @param {Element} el
 * @returns {DialogContext}
 */
export function useDialog(el) {
  const host = /** @type {(Element & { context?: DialogContext }) | null} */ (el.closest('issue-dialog'));
  if (!host?.context) throw new Error('This part belongs inside an issue-dialog: ');
  return host.context;
}
