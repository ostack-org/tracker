import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { computed, type MaybeRefOrGetter, toValue } from 'vue';
import type { MemoryFilter } from '@/domain/memory/types';
import { memoryApi } from '@/infrastructure/api/memory/memoryApi';

export const memoryKey = (org: string) => ['memories', org];

export function useMemories(org: MaybeRefOrGetter<string>, filter: MaybeRefOrGetter<MemoryFilter>) {
  return useQuery({
    queryKey: computed(() => [...memoryKey(toValue(org)), { ...toValue(filter) }]),
    queryFn: () => memoryApi.list(toValue(org), toValue(filter)),
    placeholderData: keepPreviousData,
  });
}
