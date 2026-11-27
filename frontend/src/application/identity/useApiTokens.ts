// Your API tokens in an organization: list, create (the secret comes back
// once) and revoke.
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { computed, ref, toValue, type MaybeRefOrGetter } from 'vue';
import { ownTokens, type NewApiToken } from '@/domain/identity/apiTokens';
import { identityApi } from '@/infrastructure/api/identity/identityApi';
import { errorMessage } from '@/shared/domain/errors';
import { useSession } from './session';

export function useApiTokens(org: MaybeRefOrGetter<string>) {
  const qc = useQueryClient();
  const session = useSession();
  const key = computed(() => ['api-tokens', toValue(org)]);
  const error = ref('');
  /** The token just created, with its secret, until dismissed. */
  const created = ref<{ name: string; token: string } | null>(null);

  const list = useQuery({ queryKey: key, queryFn: () => identityApi.tokens(toValue(org)) });
  const tokens = computed(() => ownTokens(list.data.value ?? [], session.me?.user.id));
  const refresh = () => qc.invalidateQueries({ queryKey: key.value });

  const create = useMutation({
    mutationFn: (t: NewApiToken) =>
      identityApi.createToken(toValue(org), { ...t, name: t.name.trim() }),
    onMutate: () => {
      error.value = '';
    },
    onSuccess: (r, t) => {
      created.value = { name: t.name.trim(), token: r.token };
    },
    onError: (e) => {
      error.value = errorMessage(e);
    },
    onSettled: refresh,
  });
  const revoke = useMutation({
    mutationFn: (id: string) => identityApi.revokeToken(toValue(org), id),
    onMutate: () => {
      error.value = '';
    },
    onError: (e) => {
      error.value = errorMessage(e);
    },
    onSettled: refresh,
  });

  return { list, tokens, create, revoke, created, error };
}
