// @ts-check
// An item's activity, newest first. Comments are the people's conversation;
// what a coding agent wrote or changed has a tab of its own. History keeps
// every change, the agent's included, and All shows everything.
/**
 * @typedef {import('./types.js').Comment} Comment
 * @typedef {import('./types.js').HistoryEntry} HistoryEntry
 * @typedef {'all' | 'comments' | 'history' | 'agent'} ActivityTab
 * @typedef {{ kind: 'comment', at: string, c: Comment } | { kind: 'history', at: string, h: HistoryEntry }} Activity
 */

/**
 * Whether a coding agent wrote or made the entry.
 * @param {Activity} a
 */
export const byAgent = (a) => !!(a.kind === 'comment' ? a.c.agent : a.h.agent);

/** @type {Record<ActivityTab, (a: Activity) => boolean>} */
const shows = {
  all: () => true,
  comments: (a) => a.kind === 'comment' && !byAgent(a),
  history: (a) => a.kind === 'history',
  agent: byAgent,
};

/**
 * @param {ActivityTab} tab
 * @param {Comment[]} comments
 * @param {HistoryEntry[]} history
 * @returns {Activity[]}
 */
export function mergeActivity(tab, comments, history) {
  /** @type {Activity[]} */
  const all = [
    ...comments.map((c) => /** @type {Activity} */ ({ kind: 'comment', at: c.created_at, c })),
    ...history.map((h) => /** @type {Activity} */ ({ kind: 'history', at: h.at, h })),
  ];
  return all.filter(shows[tab]).sort((a, b) => (a.at < b.at ? 1 : -1));
}

/**
 * The coding agent that worked on the item last, or null if none has.
 * @param {Comment[]} comments
 * @param {HistoryEntry[]} history
 * @returns {string | null}
 */
export function latestAgent(comments, history) {
  const last = mergeActivity('agent', comments, history)[0];
  return last ? ((last.kind === 'comment' ? last.c.agent : last.h.agent) ?? null) : null;
}

/** @type {Record<string, string>} */
const renamed = {
  assignee_id: 'Assignee',
  reporter_id: 'Reporter',
  status_id: 'Status',
  priority_id: 'Priority',
  type_id: 'Work type',
  parent_id: 'Parent',
  agent: 'Agent status',
};
/** @param {string} f */
export const changedFieldName = (f) =>
  renamed[f] ?? f.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
