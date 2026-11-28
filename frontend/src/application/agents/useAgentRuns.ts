// The agent runs that show across an organization's issues, for views of many
// issues at once such as a board. Like a single run, asked again each minute
// while any is active, since a silent agent turns idle with no change.
import { useQuery } from '@tanstack/vue-query';
import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { isActive, type AgentRun } from '@/domain/agents/run';
import { agentApi } from '@/infrastructure/api/agents/agentApi';
import { agentRunsKey } from './useAgentRun';

export function useAgentRuns(org: MaybeRefOrGetter<string>) {
  const query = useQuery({
    queryKey: computed(() => agentRunsKey(toValue(org))),
    queryFn: () => agentApi.shown(toValue(org)),
    refetchInterval: (q) => (q.state.data?.some(isActive) ? 60_000 : false),
  });
  const byKey = computed(() => new Map((query.data.value ?? []).map((r) => [r.key ?? '', r])));
  /** The run an issue shows, or null. */
  const runOf = (key: string): AgentRun | null => byKey.value.get(key) ?? null;
  return { runOf };
}
