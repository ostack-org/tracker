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
 * The create form offers standard types and epics. A sub-task is added from its
 * parent, and initiatives are created in the Initiatives section.
 * @param {IssueType} type
 */
export const offeredOnCreate = (type) => type.hierarchy_level === 0 || type.hierarchy_level === 1;
/**
 * A parent is exactly one level up.
 * @param {number} candidate
 * @param {number} child
 */
export const isParentLevel = (candidate, child) => candidate === child + 1;

/** The type a new child at a level gets unless someone picks another. */
const preferredChild = { 0: 'Story' };

/**
 * What an item's children are called, the types a new one may have (those one
 * level down) and the one it gets by default: a story under an epic.
 * @param {Issue | undefined} issue
 * @param {IssueType[] | undefined} types
 */
export function childKind(issue, types) {
  const level = issue ? issue.type.hierarchy_level - 1 : 0;
  const subtask = level < 0;
  const fits = (types ?? []).filter((t) => (subtask ? t.hierarchy_level < 0 : t.hierarchy_level === level)).map((t) => t.name);
  const options = fits.length ? fits : subtask ? ['Sub-task'] : ['Story', 'Task', 'Bug'];
  const preferred = /** @type {Record<number, string>} */ (preferredChild)[level];
  return {
    level,
    heading: subtask ? 'Subtasks' : 'Child work items',
    noun: subtask ? 'subtask' : 'child work item',
    addLabel: subtask ? 'Add subtask' : 'Add child',
    types: options,
    type: preferred && options.includes(preferred) ? preferred : options[0],
  };
}
/** @param {IssueType[]} types */
export const byLevel = (types) => [...types].sort((a, b) => b.hierarchy_level - a.hierarchy_level);
