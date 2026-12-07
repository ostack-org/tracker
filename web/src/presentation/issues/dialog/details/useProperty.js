// @ts-check
// What every property of the open item needs.
import { computed } from '@ostack/core/reactive/index.js';
import { useDialog } from '../context.js';

/** @param {Element} el the property element */
export function useProperty(el) {
  const { work, goTo } = useDialog(el);
  return {
    work,
    goTo,
    issue: computed(() => /** @type {import('@/domain/issues/types.js').Issue} */ (work.item())),
    canEdit: work.canEdit,
    /** @param {Record<string, unknown>} changes */
    update: (changes) => work.update.mutate(changes),
  };
}
