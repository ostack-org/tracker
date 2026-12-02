// @ts-check
// A coding agent's run on an issue, as the server shows it. The server decides
// the status, including idle after a silence.

/**
 * @typedef {'working' | 'waiting' | 'blocked' | 'idle' | 'done' | 'failed' | 'stopped'} AgentStatus
 * @typedef {'live' | 'attention' | 'quiet' | 'good' | 'bad'} StatusLook
 *
 * @typedef {object} AgentRun
 * @property {string} id
 * @property {string} agent runtime id, such as claude_code
 * @property {import('@/shared/domain/person.js').Person | null} person whose agent it is
 * @property {AgentStatus} status
 * @property {string} [note]
 * @property {string} started_at
 * @property {string} seen_at
 * @property {string} [finished_at]
 * @property {boolean} mine whether it is the viewer's own agent
 * @property {string} [key] the issue's key, in lists of runs
 *
 * @typedef {object} StatusLookup
 * @property {string} label in full, as in the issue's details
 * @property {string} short one word, where room is short, as on a card
 * @property {StatusLook} look
 */

/** @type {Record<AgentStatus, StatusLookup>} */
const looks = {
  working: { label: 'Working', short: 'Working', look: 'live' },
  waiting: { label: 'Waiting for you', short: 'Waiting', look: 'attention' },
  blocked: { label: 'Blocked', short: 'Blocked', look: 'bad' },
  idle: { label: 'Idle', short: 'Idle', look: 'quiet' },
  done: { label: 'Done', short: 'Done', look: 'good' },
  failed: { label: 'Failed', short: 'Failed', look: 'bad' },
  stopped: { label: 'Stopped', short: 'Stopped', look: 'quiet' },
};

/**
 * How a status reads; "waiting" addresses the person whose agent it is.
 * @param {AgentRun} run
 * @returns {StatusLookup}
 */
export function describeStatus(run) {
  const d = looks[run.status] ?? looks.stopped;
  if (run.status === 'waiting' && !run.mine)
    return { ...d, label: `Waiting for ${run.person?.display_name ?? 'its person'}` };
  return d;
}

/** Whether the agent is still on the issue. @param {AgentRun} run */
export const isActive = (run) =>
  run.status === 'working' || run.status === 'waiting' || run.status === 'blocked' || run.status === 'idle';

/** Whether a card shows the run: while the agent is on it, or when it failed. @param {AgentRun} run */
export const showsOnCard = (run) => isActive(run) || run.status === 'failed';
