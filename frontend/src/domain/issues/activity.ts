// An item's activity, newest first. Comments are the people's conversation;
// what a coding agent wrote or changed has a tab of its own. History keeps
// every change, the agent's included, and All shows everything.
import type { Comment, HistoryEntry } from './types';

export type ActivityTab = 'all' | 'comments' | 'history' | 'agent';
export type Activity =
  { kind: 'comment'; at: string; c: Comment } | { kind: 'history'; at: string; h: HistoryEntry };

/** Whether a coding agent wrote or made the entry. */
export const byAgent = (a: Activity) => !!(a.kind === 'comment' ? a.c.agent : a.h.agent);

const shows: Record<ActivityTab, (a: Activity) => boolean> = {
  all: () => true,
  comments: (a) => a.kind === 'comment' && !byAgent(a),
  history: (a) => a.kind === 'history',
  agent: byAgent,
};

export function mergeActivity(
  tab: ActivityTab,
  comments: Comment[],
  history: HistoryEntry[],
): Activity[] {
  const all: Activity[] = [
    ...comments.map((c): Activity => ({ kind: 'comment', at: c.created_at, c })),
    ...history.map((h): Activity => ({ kind: 'history', at: h.at, h })),
  ];
  return all.filter(shows[tab]).sort((a, b) => (a.at < b.at ? 1 : -1));
}

/** The coding agent that worked on the item last, or null if none has. */
export function latestAgent(comments: Comment[], history: HistoryEntry[]): string | null {
  const last = mergeActivity('agent', comments, history)[0];
  return last ? ((last.kind === 'comment' ? last.c.agent : last.h.agent) ?? null) : null;
}

const renamed: Record<string, string> = {
  assignee_id: 'Assignee',
  reporter_id: 'Reporter',
  status_id: 'Status',
  priority_id: 'Priority',
  type_id: 'Work type',
  parent_id: 'Parent',
  agent: 'Agent status',
};
export const changedFieldName = (f: string) =>
  renamed[f] ?? f.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
