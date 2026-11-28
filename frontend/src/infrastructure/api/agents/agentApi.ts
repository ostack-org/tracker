import { get, orgPath } from '@/infrastructure/http/client';
import type { AgentRun } from '@/domain/agents/run';

const path = (org: string, key: string) =>
  `${orgPath(org)}/issues/${encodeURIComponent(key)}/agent`;

export const agentApi = {
  current: (org: string, key: string) =>
    get<{ run: AgentRun | null }>(path(org, key)).then((r) => r.run),
  /** Every run that shows on an issue the viewer can see, each with its key. */
  shown: (org: string) =>
    get<{ runs: AgentRun[] }>(`${orgPath(org)}/agents/runs`).then((r) => r.runs),
};
