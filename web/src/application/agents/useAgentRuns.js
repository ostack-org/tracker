// @ts-check
// The agent runs that show across an organization's issues, for views of many
// issues at once such as a board. Like a single run, asked again each minute
// while any is active, since a silent agent turns idle with no change.
import { computed, read } from '@/shared/reactive/index.js';
import { query } from '@/shared/query/index.js';
import { isActive } from '@/domain/agents/run.js';
import { agentApi } from '@/infrastructure/api/agents/agentApi.js';
import { agentRunsKey } from './useAgentRun.js';

/** @param {import('@/shared/reactive/signals.js').MaybeGetter<string>} org */
export function useAgentRuns(org) {
  const q = query({
    key: () => agentRunsKey(read(org)),
    fn: () => agentApi.shown(read(org)),
    refetchInterval: (runs) => (runs?.some(isActive) ? 60_000 : false),
  });
  const byKey = computed(() => new Map((q.data() ?? []).map((r) => [r.key ?? '', r])));
  /** The run an issue shows, or null. @param {string} key */
  const runOf = (key) => byKey().get(key) ?? null;
  return { runOf };
}
