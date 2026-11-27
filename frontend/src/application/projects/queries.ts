import { useQuery, type QueryClient } from '@tanstack/vue-query';
import { computed, type MaybeRefOrGetter, toValue } from 'vue';
import type { PlanKind } from '@/domain/projects/types';
import { projectApi } from '@/infrastructure/api/projects/projectApi';

type Source = MaybeRefOrGetter<string>;

export function useProjects(org: Source) {
  return useQuery({
    queryKey: computed(() => ['projects', toValue(org), '']),
    queryFn: () => projectApi.list(toValue(org)),
  });
}
export function useProject(org: Source, id: Source) {
  return useQuery({
    queryKey: computed(() => ['project', toValue(org), toValue(id)]),
    queryFn: () => projectApi.get(toValue(org), toValue(id)),
  });
}
export const itemsQuery = (org: string, id: string) => ({
  queryKey: ['project-items', org, id],
  queryFn: () => projectApi.items(org, id),
});

export function useInitiatives(org: Source) {
  return useQuery({
    queryKey: computed(() => ['initiatives', toValue(org)]),
    queryFn: () => projectApi.initiatives(toValue(org)),
  });
}
export function useInitiative(org: Source, id: Source) {
  return useQuery({
    queryKey: computed(() => ['initiative', toValue(org), toValue(id)]),
    queryFn: () => projectApi.initiative(toValue(org), toValue(id)),
  });
}
export function useUpdates(org: Source, kind: PlanKind, id: Source) {
  return useQuery({
    queryKey: computed(() => ['updates', toValue(org), kind, toValue(id)]),
    queryFn: () => projectApi.updates(toValue(org), kind, toValue(id)),
  });
}
/** Projects and initiatives show each other, so a change refreshes both. */
export const refreshPlans = (qc: QueryClient, org: string) =>
  Promise.all(
    ['project', 'projects', 'initiative', 'initiatives'].map((k) =>
      qc.invalidateQueries({ queryKey: [k, org] }),
    ),
  );
