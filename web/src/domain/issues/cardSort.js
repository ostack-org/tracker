// @ts-check
import { categoryOrder } from './status.js';
import { priorityRank } from './priority.js';
/**
 * @typedef {import('./types.js').Card} Card
 * @typedef {'key' | 'title' | 'status' | 'assignee' | 'priority' | 'updated'} SortColumn
 * @typedef {{ by: SortColumn, asc: boolean } | null} Sort
 */

const last = '￿';
/**
 * @param {Card} c
 * @param {SortColumn} by
 * @returns {string | number}
 */
function sortValue(c, by) {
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
  }
}
/**
 * @param {Card[]} cards
 * @param {Sort} sort
 * @returns {Card[]}
 */
export function sortCards(cards, sort) {
  if (!sort) return cards;
  return [...cards].sort((a, b) => {
    const x = sortValue(a, sort.by),
      y = sortValue(b, sort.by);
    return (x < y ? -1 : x > y ? 1 : 0) * (sort.asc ? 1 : -1);
  });
}
/**
 * Clicking a column cycles: first direction, reversed, unsorted. Updates start newest first.
 * @param {Sort} sort
 * @param {SortColumn} column
 * @returns {Sort}
 */
export function nextSort(sort, column) {
  if (sort?.by !== column) return { by: column, asc: column !== 'updated' };
  return sort.asc ? { by: column, asc: false } : null;
}
