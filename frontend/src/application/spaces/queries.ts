import { useQuery, type QueryClient } from '@tanstack/vue-query';
import { computed, type MaybeRefOrGetter, toValue } from 'vue';
import { spacesApi } from '@/infrastructure/api/spaces/spacesApi';

export function useSpaces(org: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['spaces', toValue(org)]),
    queryFn: () => spacesApi.list(toValue(org)),
  });
}
/** The spaces list outside a component, through the same cache as useSpaces. */
export function fetchSpaces(qc: QueryClient, org: string) {
  return qc.fetchQuery({ queryKey: ['spaces', org], queryFn: () => spacesApi.list(org) });
}
export function useSpace(org: MaybeRefOrGetter<string>, key: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['space', toValue(org), toValue(key)]),
    queryFn: () => spacesApi.get(toValue(org), toValue(key)),
    enabled: computed(() => !!toValue(key)),
  });
}
/** Call after anything that changes a space or the list of spaces. */
export function invalidateSpaces(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ['space'] });
  qc.invalidateQueries({ queryKey: ['spaces'] });
}
