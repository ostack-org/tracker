// @ts-check
import { hasColumns } from './columns.js';

/**
 * @typedef {{ title: string, type: string, priority: string, labels: string, assignee: string | null, level: number }} Candidate
 */

/** @param {string[] | undefined} want @param {string[]} have */
const misses = (want, have) => !!want?.length && !want.some((w) => have.some((h) => h.toLowerCase() === w.toLowerCase()));

/**
 * Why a new item would not show on a board, or '' when it would.
 * @param {import('./types.js').Board} board
 * @param {Candidate} item
 * @param {string | undefined} me
 */
export function hiddenReason(board, item, me) {
  const c = board.criteria;
  if (item.level > 0 && hasColumns(board.type)) return `${item.type} items don't appear as cards on this board.`;
  if (misses(c.types, [item.type])) return `This board only shows: ${c.types?.join(', ')}.`;
  if (misses(c.priorities, [item.priority])) return `This board only shows priority: ${c.priorities?.join(', ')}.`;
  if (misses(c.labels, item.labels.split(/[\s,]+/))) return `This board only shows items labelled: ${c.labels?.join(', ')}.`;
  if (misses(c.assignees, [item.assignee ?? 'unassigned', item.assignee && item.assignee === me ? 'me' : '']))
    return 'This board is filtered by assignee, and this one does not match.';
  if (c.status_categories?.length && !c.status_categories.includes('todo')) return 'This board does not show new (To Do) items.';
  if (c.text && !item.title.toLowerCase().includes(c.text.toLowerCase())) return `This board only shows summaries containing “${c.text}”.`;
  return '';
}
