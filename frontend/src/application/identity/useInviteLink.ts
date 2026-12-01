// An organization's invite link: anyone who opens it within a day can join.
// Its token is shown once, when made; making a new link ends the old one.
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { computed, ref, toValue, type MaybeRefOrGetter } from 'vue';
import { inviteUrl } from '@/domain/identity/setup';
import { setupApi } from '@/infrastructure/api/identity/setupApi';
import { errorMessage } from '@/shared/domain/errors';

export function useInviteLink(org: MaybeRefOrGetter<string>) {
  const qc = useQueryClient();
  const key = computed(() => ['invite-link', toValue(org)]);
  const error = ref('');
  /** The link just made, until the page is left. */
  const url = ref('');

  const live = useQuery({ queryKey: key, queryFn: () => setupApi.inviteLink(toValue(org)) });
  const create = useMutation({
    mutationFn: () => setupApi.createInviteLink(toValue(org)),
    onMutate: () => (error.value = ''),
    onSuccess: (r) => {
      url.value = inviteUrl(location.origin, r.token);
      qc.setQueryData(key.value, r.link);
    },
    onError: (e) => (error.value = errorMessage(e)),
  });
  const revoke = useMutation({
    mutationFn: () => setupApi.revokeInviteLink(toValue(org)),
    onMutate: () => (error.value = ''),
    onSuccess: () => {
      url.value = '';
      qc.setQueryData(key.value, null);
    },
    onError: (e) => (error.value = errorMessage(e)),
  });
  return { live, url, create, revoke, error };
}
