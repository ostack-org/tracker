// @ts-check
import { computed, read } from '@ostack/core/reactive/index.js';
import { canContribute, isOrgAdmin } from '@/domain/identity/roles.js';
import { useSession } from './session.js';

/**
 * What the signed-in user may do in an organization.
 * @param {import('@ostack/core/reactive/signals.js').MaybeGetter<string>} org
 */
export function useOrgRole(org) {
  const session = useSession();
  const current = computed(() => session.orgs().find((o) => o.subdomain === read(org)));
  return {
    current,
    canWrite: computed(() => canContribute(current()?.role)),
    isAdmin: computed(() => isOrgAdmin(current()?.role)),
  };
}
