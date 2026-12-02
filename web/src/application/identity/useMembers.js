// @ts-check
import { read } from '@/shared/reactive/index.js';
import { query } from '@/shared/query/index.js';
import { identityApi } from '@/infrastructure/api/identity/identityApi.js';

/**
 * The organization's active members.
 * @param {import('@/shared/reactive/signals.js').MaybeGetter<string>} org
 */
export function useMembers(org) {
  return query({
    key: () => ['members', read(org)],
    fn: () => identityApi.members(read(org)).then((all) => all.filter((m) => m.is_active)),
    staleTime: 300_000,
  });
}
