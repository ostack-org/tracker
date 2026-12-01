import { useMutation, useQueryClient } from '@tanstack/vue-query';
import { type MaybeRefOrGetter, toValue } from 'vue';
import { spacesApi } from '@/infrastructure/api/spaces/spacesApi';
import { invalidateSpaces } from './queries';

/** Joining and leaving spaces by yourself. */
export function useMembership(org: MaybeRefOrGetter<string>) {
  const qc = useQueryClient();
  const changed = () => {
    invalidateSpaces(qc);
    qc.invalidateQueries({ queryKey: ['space-members'] });
  };
  const join = useMutation({
    mutationFn: (key: string) => spacesApi.join(toValue(org), key),
    onSuccess: changed,
  });
  const leave = useMutation({
    mutationFn: (key: string) => spacesApi.leave(toValue(org), key),
    onSuccess: changed,
  });
  return { join, leave };
}
