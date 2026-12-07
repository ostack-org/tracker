// @ts-check
import {
  assigneesOf,
  emptyFilter,
  isFiltering,
  matchesFilter,
  parentOptionsOf,
  typeOptionsOf,
} from '@/domain/issues/cardFilter.js';
import { computed, signal } from '@ostack/core/reactive/index.js';

/**
 * @typedef {import('@/domain/issues/types.js').Card} Card
 * @typedef {ReturnType<typeof useCardFilter>} CardFilterModel
 */

/**
 * The filter a person has set over some cards, and what can be filtered on.
 * @param {() => Card[]} cards
 */
export function useCardFilter(cards) {
  const filter = signal(emptyFilter());
  /** @param {Partial<import('@/domain/issues/cardFilter.js').CardFilter>} changes */
  const set = (changes) => filter.update((f) => ({ ...f, ...changes }));
  return {
    filter,
    set,
    people: computed(() => assigneesOf(cards())),
    hasUnassigned: computed(() => cards().some((c) => !c.assignee)),
    typeOptions: computed(() => typeOptionsOf(cards())),
    parentOptions: computed(() => parentOptionsOf(cards())),
    active: computed(() => isFiltering(filter())),
    /** @param {Card} c */
    match: (c) => matchesFilter(c, filter()),
    /** @param {string} id */
    toggleAssignee(id) {
      const assignees = filter.peek().assignees;
      set({ assignees: assignees.includes(id) ? assignees.filter((x) => x !== id) : [...assignees, id] });
    },
    clear: () => filter.set(emptyFilter()),
  };
}
