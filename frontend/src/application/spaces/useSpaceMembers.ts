import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { computed, type MaybeRefOrGetter, toValue } from 'vue';
import { canAdministerSpace, sortMembers } from '@/domain/spaces/space';
import type { SpaceRole } from '@/domain/spaces/types';
import { spacesApi } from '@/infrastructure/api/spaces/spacesApi';
import { invalidateSpaces, useSpace } from './queries';

/** Who holds which role in a space, and changing it. */
export function useSpaceMembers(org: MaybeRefOrGetter<string>, key: MaybeRefOrGetter<string>) {
  const qc = useQueryClient();
  const space = useSpace(org, key);
  const canAdmin = computed(() => canAdministerSpace(space.data.value));
  const queryKey = computed(() => ['space-members', toValue(org), toValue(key)]);
  const members = useQuery({
    queryKey,
    queryFn: () => spacesApi.members(toValue(org), toValue(key)),
    select: sortMembers,
  });
  const groups = useQuery({
    queryKey: computed(() => ['groups', toValue(org)]),
    queryFn: () => spacesApi.groups(toValue(org)),
    enabled: canAdmin,
    staleTime: 300_000,
  });
  // A change may alter the caller's own standing in the space.
  const changed = () => {
    qc.invalidateQueries({ queryKey: queryKey.value });
    invalidateSpaces(qc);
  };
  const add = useMutation({
    mutationFn: (m: { role: SpaceRole; user_id?: string; group_id?: string }) =>
      spacesApi.addMember(toValue(org), toValue(key), m),
    onSuccess: changed,
  });
  const setRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: SpaceRole }) =>
      spacesApi.setMemberRole(toValue(org), toValue(key), id, role),
    onSuccess: changed,
  });
  const remove = useMutation({
    mutationFn: (id: string) => spacesApi.removeMember(toValue(org), toValue(key), id),
    onSuccess: changed,
  });
  const userIds = computed(
    () => new Set((members.data.value ?? []).flatMap((m) => (m.user ? [m.user.id] : []))),
  );
  const groupIds = computed(
    () => new Set((members.data.value ?? []).flatMap((m) => (m.group ? [m.group.id] : []))),
  );
  const error = computed(
    () =>
      add.error.value?.message ??
      setRole.error.value?.message ??
      remove.error.value?.message ??
      members.error.value?.message,
  );
  return { canAdmin, members, groups, userIds, groupIds, add, setRole, remove, error };
}
