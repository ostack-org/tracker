import { categoryOrder } from './status';
import { priorityRank } from './priority';
import type { Card } from './types';

export type SortColumn = 'key' | 'title' | 'status' | 'assignee' | 'priority' | 'updated' | 'due';
export type Sort = { by: SortColumn; asc: boolean } | null;

const last = '￿';
function sortValue(c: Card, by: SortColumn): string | number {
  switch (by) {
    case 'key': {
      const [s, n] = c.key.split('-');
      return `${s}-${String(n).padStart(8, '0')}`;
    }
    case 'title':
      return c.title.toLowerCase();
    case 'status':
      return categoryOrder[c.status.category] * 1000 + c.status.name.charCodeAt(0);
    case 'assignee':
      return c.assignee?.display_name.toLowerCase() ?? last;
    case 'priority':
      return priorityRank(c.priority);
    case 'updated':
      return c.updated_at;
    case 'due':
      return c.due_date ?? last;
  }
}
export function sortCards(cards: Card[], sort: Sort): Card[] {
  if (!sort) return cards;
  return [...cards].sort((a, b) => {
    const x = sortValue(a, sort.by),
      y = sortValue(b, sort.by);
    return (x < y ? -1 : x > y ? 1 : 0) * (sort.asc ? 1 : -1);
  });
}
/** Clicking a column cycles: first direction, reversed, unsorted. Updates start newest first. */
export function nextSort(sort: Sort, column: SortColumn): Sort {
  if (sort?.by !== column) return { by: column, asc: column !== 'updated' };
  return sort.asc ? { by: column, asc: false } : null;
}
export const isOverdue = (c: Card) =>
  !!c.due_date &&
  c.status.category !== 'done' &&
  new Date(c.due_date) < new Date(new Date().toDateString());
