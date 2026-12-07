// @ts-check
// The agent run an issue shows, kept current by live updates. While a run is
// working it is asked again each minute too, since it turns idle with no change.
import { computed, read } from '@ostack/core/reactive/index.js';
import { query } from '@ostack/core/query/index.js';
import { isActive } from '@/domain/agents/run.js';
import { agentApi } from '@/infrastructure/api/agents/agentApi.js';

/** @typedef {import('@ostack/core/reactive/signals.js').MaybeGetter<string>} Source */

/** @param {string} org @param {string} key */
export const agentRunKey = (org, key) => ['agent-run', org, key];
/** @param {string} org */
export const agentRunsKey = (org) => ['agent-runs', org];

/** @param {Source} org @param {Source} key */
export function useAgentRun(org, key) {
  const q = query({
    key: () => agentRunKey(read(org), read(key)),
    fn: () => agentApi.current(read(org), read(key)),
    refetchInterval: (run) => (run && isActive(run) ? 60_000 : false),
  });
  return { run: computed(() => q.data() ?? null) };
}
