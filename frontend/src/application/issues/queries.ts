import { useQuery } from '@tanstack/vue-query';
import { computed, type MaybeRefOrGetter, toValue } from 'vue';
import type { Criteria } from '@/domain/issues/types';
import { configApi } from '@/infrastructure/api/issues/configApi';
import { issueApi } from '@/infrastructure/api/issues/issueApi';

type Source = MaybeRefOrGetter<string>;

/** A query about one work item, idle until there is a key. */
function useItemQuery<T>(
  name: string,
  org: Source,
  key: MaybeRefOrGetter<string | null>,
  fetch: (org: string, key: string) => Promise<T>,
) {
  const k = computed(() => toValue(key));
  return useQuery({
    queryKey: computed(() => [name, toValue(org), k.value]),
    enabled: computed(() => !!k.value),
    queryFn: () => fetch(toValue(org), k.value!),
  });
}
export function useIssue(org: Source, key: MaybeRefOrGetter<string | null>) {
  return {
    issue: useItemQuery('issue', org, key, issueApi.get),
    transitions: useItemQuery('transitions', org, key, issueApi.transitions),
    comments: useItemQuery('comments', org, key, issueApi.comments),
    links: useItemQuery('links', org, key, issueApi.links),
  };
}
export const useHistory = (org: Source, key: MaybeRefOrGetter<string | null>) =>
  useItemQuery('history', org, key, issueApi.history);

export function useIssueConfig(org: Source, space: Source) {
  return useQuery({
    queryKey: computed(() => ['issue-config', toValue(org), toValue(space)]),
    queryFn: () => configApi.issueConfig(toValue(org), toValue(space)),
    staleTime: 300_000,
  });
}
/** What work items show: a space's layout, or the organization's template without one. */
export function useLayout(org: Source, space: Source) {
  return useQuery({
    queryKey: computed(() => ['layout', toValue(org), toValue(space)]),
    queryFn: () => configApi.layout(toValue(org), toValue(space)),
    staleTime: 300_000,
  });
}
export function useLinkTypes(org: Source) {
  return useQuery({
    queryKey: computed(() => ['link-types', toValue(org)]),
    queryFn: () => configApi.linkTypes(toValue(org)),
    staleTime: 300_000,
  });
}
export function useSearch(org: Source, criteria: MaybeRefOrGetter<Criteria>, max = 500) {
  return useQuery({
    queryKey: computed(() => ['issues', 'search', toValue(org), toValue(criteria), max]),
    queryFn: () => issueApi.searchAll(toValue(org), toValue(criteria), max),
  });
}
