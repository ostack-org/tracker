// @ts-check
// Your API tokens in an organization: list, create (the secret comes back
// once) and revoke.
import { computed, read, signal } from '@ostack/core/reactive/index.js';
import { invalidate, mutation, query } from '@ostack/core/query/index.js';
import { ownTokens } from '@/domain/identity/apiTokens.js';
import { identityApi } from '@/infrastructure/api/identity/identityApi.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useSession } from './session.js';

/** @param {import('@ostack/core/reactive/signals.js').MaybeGetter<string>} org */
export function useApiTokens(org) {
  const session = useSession();
  const key = () => ['api-tokens', read(org)];
  const error = signal('');
  /** The token just created, with its secret, until dismissed. */
  const created = signal(/** @type {{ name: string, token: string } | null} */ (null));

  const list = query({ key, fn: () => identityApi.tokens(read(org)) });
  const tokens = computed(() => ownTokens(list.data() ?? [], session.me()?.user.id));
  const refresh = () => void invalidate(key());
  /** @param {unknown} e */
  const fail = (e) => error.set(errorMessage(e));

  const create = mutation({
    /** @param {import('@/domain/identity/apiTokens.js').NewApiToken} t */
    fn: (t) => (error.set(''), identityApi.createToken(read(org), { ...t, name: t.name.trim() })),
    onSuccess: (r, t) => created.set({ name: t.name.trim(), token: r.token }),
    onError: fail,
    onSettled: refresh,
  });
  const revoke = mutation({
    /** @param {string} id */
    fn: (id) => (error.set(''), identityApi.revokeToken(read(org), id)),
    onError: fail,
    onSettled: refresh,
  });

  return { list, tokens, create, revoke, created, error };
}
