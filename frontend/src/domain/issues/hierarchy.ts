// Levels: above standard (epic, 1+), standard (0) and sub-tasks (below 0).
import type { Issue, IssueType } from './types';

export const levelNames: Record<number, string> = {
  1: 'Above standard (e.g. epic)',
  0: 'Standard',
  [-1]: 'Sub-task',
};

export const canHaveChildren = (issue: Issue) => issue.type.hierarchy_level >= 0;
export const canBeParented = (issue: Issue) => issue.type.hierarchy_level >= 0;
/** A parent is exactly one level up. */
export const isParentLevel = (candidate: number, child: number) => candidate === child + 1;

/** What an item's children are called and what type a new one gets. */
export function childKind(issue: Issue | undefined, types: IssueType[] | undefined) {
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
export const byLevel = (types: IssueType[]) =>
  [...types].sort((a, b) => b.hierarchy_level - a.hierarchy_level);
