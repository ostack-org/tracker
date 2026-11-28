// A coding agent's run on an issue, as the server shows it. The server decides
// the status, including idle after a silence.
import type { Person } from '@/shared/domain/person';

export type AgentStatus =
  'working' | 'waiting' | 'blocked' | 'idle' | 'done' | 'failed' | 'stopped';

export interface AgentRun {
  id: string;
  /** Runtime id, such as claude_code. */
  agent: string;
  /** Whose agent it is. */
  person: Person | null;
  status: AgentStatus;
  note?: string;
  started_at: string;
  seen_at: string;
  finished_at?: string;
  /** Whether it is the viewer's own agent. */
  mine: boolean;
  /** The issue's key, in lists of runs. */
  key?: string;
}

export type StatusLook = 'live' | 'attention' | 'quiet' | 'good' | 'bad';

export interface StatusLookup {
  /** In full, as in the issue's details. */
  label: string;
  /** One word, where room is short, as on a card. */
  short: string;
  look: StatusLook;
}

const looks: Record<AgentStatus, StatusLookup> = {
  working: { label: 'Working', short: 'Working', look: 'live' },
  waiting: { label: 'Waiting for you', short: 'Waiting', look: 'attention' },
  blocked: { label: 'Blocked', short: 'Blocked', look: 'bad' },
  idle: { label: 'Idle', short: 'Idle', look: 'quiet' },
  done: { label: 'Done', short: 'Done', look: 'good' },
  failed: { label: 'Failed', short: 'Failed', look: 'bad' },
  stopped: { label: 'Stopped', short: 'Stopped', look: 'quiet' },
};

/** How a status reads; "waiting" addresses the person whose agent it is. */
export function describeStatus(run: AgentRun): StatusLookup {
  const d = looks[run.status] ?? looks.stopped;
  if (run.status === 'waiting' && !run.mine)
    return { ...d, label: `Waiting for ${run.person?.display_name ?? 'its person'}` };
  return d;
}

/** Whether a card shows the run: while the agent is on it, or when it failed. */
export const showsOnCard = (run: AgentRun) => isActive(run) || run.status === 'failed';

/** Whether the agent is still on the issue. */
export const isActive = (run: AgentRun) =>
  run.status === 'working' ||
  run.status === 'waiting' ||
  run.status === 'blocked' ||
  run.status === 'idle';
