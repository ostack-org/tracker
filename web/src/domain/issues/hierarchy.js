// @ts-check
// Levels: above standard (epic, 1+), standard (0) and sub-tasks (below 0).
/** @typedef {import('./types.js').Issue} Issue */
/** @typedef {import('./types.js').IssueType} IssueType */

/** @type {Record<number, string>} */
export const levelNames = {
  1: 'Above standard (e.g. epic)',
  0: 'Standard',
  [-1]: 'Sub-task',
};

/** @param {Issue} issue */
export const canHaveChildren = (issue) => issue.type.hierarchy_level >= 0;
/** @param {Issue} issue */
export const canBeParented = (issue) => issue.type.hierarchy_level >= 0;
/**
 * A parent is exactly one level up.
 * @param {number} candidate
 * @param {number} child
 */
export const isParentLevel = (candidate, child) => candidate === child + 1;

/**
 * What an item's children are called and what type a new one gets.
 * @param {Issue | undefined} issue
 * @param {IssueType[] | undefined} types
 */
export function childKind(issue, types) {
  const level = issue ? issue.type.hierarchy_level - 1 : 0;
  const subtask = level < 0;
  return {
    level,
    heading: subtask ? 'Subtasks' : 'Child work items',
    noun: subtask ? 'subtask' : 'child work item',
    addLabel: subtask ? 'Add subtask' : 'Add child',
    type: subtask ? (types?.find((t) => t.hierarchy_level < 0)?.name ?? 'Sub-task') : 'Task',
  };
}
/** @param {IssueType[]} types */
export const byLevel = (types) => [...types].sort((a, b) => b.hierarchy_level - a.hierarchy_level);
