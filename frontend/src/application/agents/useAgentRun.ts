// The agent run an issue shows, kept current by live updates. While a run is
// working it is asked again each minute too, since it turns idle with no change.
import { useQuery } from '@tanstack/vue-query';
import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { isActive } from '@/domain/agents/run';
import { agentApi } from '@/infrastructure/api/agents/agentApi';

type Source = MaybeRefOrGetter<string>;

export const agentRunKey = (org: string, key: string) => ['agent-run', org, key];
export const agentRunsKey = (org: string) => ['agent-runs', org];

export function useAgentRun(org: Source, key: Source) {
  const query = useQuery({
    queryKey: computed(() => agentRunKey(toValue(org), toValue(key))),
    queryFn: () => agentApi.current(toValue(org), toValue(key)),
    refetchInterval: (q) => (q.state.data && isActive(q.state.data) ? 60_000 : false),
  });
  return { run: computed(() => query.data.value ?? null) };
}
