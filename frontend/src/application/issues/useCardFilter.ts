import { computed, reactive } from 'vue';
import type { Ref } from 'vue';
import {
  assigneesOf,
  emptyFilter,
  isFiltering,
  matchesFilter,
  parentOptionsOf,
  typeOptionsOf,
} from '@/domain/issues/cardFilter';
import type { Card } from '@/domain/issues/types';

export type CardFilterModel = ReturnType<typeof useCardFilter>;

/** The filter a person has set over some cards, and what can be filtered on. */
export function useCardFilter(cards: Ref<Card[]>) {
  const filter = reactive(emptyFilter());
  return reactive({
    filter,
    people: computed(() => assigneesOf(cards.value)),
    hasUnassigned: computed(() => cards.value.some((c) => !c.assignee)),
    typeOptions: computed(() => typeOptionsOf(cards.value)),
    parentOptions: computed(() => parentOptionsOf(cards.value)),
    active: computed(() => isFiltering(filter)),
    match: (c: Card) => matchesFilter(c, filter),
    toggleAssignee(id: string) {
      filter.assignees = filter.assignees.includes(id)
        ? filter.assignees.filter((x) => x !== id)
        : [...filter.assignees, id];
    },
    clear: () => {
      Object.assign(filter, emptyFilter());
    },
  });
}
