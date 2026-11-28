// Agent runs show on issues, so they refresh when the server says an agent
// changed something there.
import { issueChangedLive } from '@/application/issues';
import { agentRunKey, agentRunsKey } from './useAgentRun';

export function watchAgentRuns() {
  issueChangedLive.subscribe(({ qc, org, key, kind }) => {
    if (kind !== 'agent') return;
    qc.invalidateQueries({ queryKey: agentRunKey(org, key) });
    qc.invalidateQueries({ queryKey: agentRunsKey(org) });
  });
}
