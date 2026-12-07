// @ts-check
// Agent runs show on issues, so they refresh when the server says an agent
// changed something there.
import { invalidate } from '@ostack/core/query/index.js';
import { issueChangedLive } from '@/application/issues/index.js';
import { agentRunKey, agentRunsKey } from './useAgentRun.js';

export function watchAgentRuns() {
  issueChangedLive.subscribe(({ org, key, kind }) => {
    if (kind !== 'agent') return;
    invalidate(agentRunKey(org, key));
    invalidate(agentRunsKey(org));
  });
}
