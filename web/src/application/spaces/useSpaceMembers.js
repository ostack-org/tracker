// @ts-check
import { computed, read } from '@ostack/core/reactive/index.js';
import { invalidate, mutation, query } from '@ostack/core/query/index.js';
import { canAdministerSpace, sortMembers } from '@/domain/spaces/space.js';
import { spacesApi } from '@/infrastructure/api/spaces/spacesApi.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { invalidateSpaces, useSpace } from './queries.js';

/** @typedef {import('@/domain/spaces/types.js').SpaceRole} SpaceRole */

/**
 * Who holds which role in a space, and changing it.
 * @param {import('./queries.js').Getter} org
 * @param {import('./queries.js').Getter} key
 */
export function useSpaceMembers(org, key) {
  const space = useSpace(org, key);
  const canAdmin = computed(() => canAdministerSpace(space.data()));
  const queryKey = () => ['space-members', read(org), read(key)];
  const list = query({ key: queryKey, fn: () => spacesApi.members(read(org), read(key)) });
  const members = computed(() => (list.data() ? sortMembers(/** @type {any} */ (list.data())) : undefined));
  const groups = query({
    key: () => ['groups', read(org)],
    fn: () => spacesApi.groups(read(org)),
    enabled: canAdmin,
    staleTime: 300_000,
  });
  // A change may alter the caller's own standing in the space.
  const changed = () => {
    invalidate(queryKey());
    invalidateSpaces();
  };
  const add = mutation({
    /** @param {{ role: SpaceRole, user_id?: string, group_id?: string }} m */
    fn: (m) => spacesApi.addMember(read(org), read(key), m),
    onSuccess: changed,
  });
  const setRole = mutation({
    /** @param {{ id: string, role: SpaceRole }} v */
    fn: ({ id, role }) => spacesApi.setMemberRole(read(org), read(key), id, role),
    onSuccess: changed,
  });
  const remove = mutation({
    /** @param {string} id */
    fn: (id) => spacesApi.removeMember(read(org), read(key), id),
    onSuccess: changed,
  });
  const userIds = computed(() => new Set((members() ?? []).flatMap((m) => (m.user ? [m.user.id] : []))));
  const groupIds = computed(() => new Set((members() ?? []).flatMap((m) => (m.group ? [m.group.id] : []))));
  const error = computed(() => {
    const e = add.error() ?? setRole.error() ?? remove.error() ?? list.error();
    return e ? errorMessage(e) : '';
  });
  return { canAdmin, list, members, groups, userIds, groupIds, add, setRole, remove, error };
}
