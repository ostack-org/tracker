import { useQuery } from '@tanstack/vue-query';
import { computed, type MaybeRefOrGetter, toValue } from 'vue';
import { identityApi } from '@/infrastructure/api/identity/identityApi';

/** The organization's active members. */
export function useMembers(org: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['members', toValue(org)]),
    queryFn: () => identityApi.members(toValue(org)).then((all) => all.filter((m) => m.is_active)),
    staleTime: 300_000,
  });
}
