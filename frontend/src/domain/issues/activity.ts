// An item's activity: comments, history, or both, newest first.
import type { Comment, HistoryEntry } from './types';

export type ActivityTab = 'all' | 'comments' | 'history';
export type Activity =
  { kind: 'comment'; at: string; c: Comment } | { kind: 'history'; at: string; h: HistoryEntry };

export function mergeActivity(
  tab: ActivityTab,
  comments: Comment[],
  history: HistoryEntry[],
): Activity[] {
  const cs: Activity[] =
    tab === 'history' ? [] : comments.map((c) => ({ kind: 'comment', at: c.created_at, c }));
  const hs: Activity[] =
    tab === 'comments' ? [] : history.map((h) => ({ kind: 'history', at: h.at, h }));
  return [...cs, ...hs].sort((a, b) => (a.at < b.at ? 1 : -1));
}

const renamed: Record<string, string> = {
  assignee_id: 'Assignee',
  reporter_id: 'Reporter',
  status_id: 'Status',
  priority_id: 'Priority',
  type_id: 'Work type',
  parent_id: 'Parent',
};
export const changedFieldName = (f: string) =>
  renamed[f] ?? f.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
