import { computed, type MaybeRefOrGetter, toValue } from 'vue';
import { canContribute, isOrgAdmin } from '@/domain/identity/roles';
import { useSession } from './session';

/** What the signed-in user may do in an organization. */
export function useOrgRole(org: MaybeRefOrGetter<string>) {
  const session = useSession();
  const current = computed(() => session.orgs.find((o) => o.subdomain === toValue(org)));
  return {
    current,
    canWrite: computed(() => canContribute(current.value?.role)),
    isAdmin: computed(() => isOrgAdmin(current.value?.role)),
  };
}
