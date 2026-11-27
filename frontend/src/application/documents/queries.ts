import { useQuery } from '@tanstack/vue-query';
import { computed, type MaybeRefOrGetter, toValue } from 'vue';
import { documentApi } from '@/infrastructure/api/documents/documentApi';

type Source = MaybeRefOrGetter<string>;

export function useDocTree(org: Source, space: Source) {
  return useQuery({
    queryKey: computed(() => ['docs', toValue(org), toValue(space)]),
    queryFn: () => documentApi.tree(toValue(org), toValue(space)),
  });
}
/** Loaded once: the editor holds the text from then on. */
export function useDoc(org: Source, space: Source, id: Source) {
  return useQuery({
    queryKey: computed(() => ['doc', toValue(org), toValue(space), toValue(id)]),
    queryFn: () => documentApi.get(toValue(org), toValue(space), toValue(id)),
    staleTime: Infinity,
  });
}
