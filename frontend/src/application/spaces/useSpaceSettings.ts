import { useMutation, useQueryClient } from '@tanstack/vue-query';
import { computed, ref, watch, type MaybeRefOrGetter, toValue } from 'vue';
import { canAdministerSpace } from '@/domain/spaces/space';
import type { Space, SpaceChanges } from '@/domain/spaces/types';
import { spacesApi } from '@/infrastructure/api/spaces/spacesApi';
import { invalidateSpaces, useSpace } from './queries';

/** A space's general settings: the form, saving it, archiving the space. */
export function useSpaceSettings(
  org: MaybeRefOrGetter<string>,
  key: MaybeRefOrGetter<string>,
  renamed: (space: Space) => void,
) {
  const qc = useQueryClient();
  const space = useSpace(org, key);
  const canAdmin = computed(() => canAdministerSpace(space.data.value));
  const form = ref({ name: '', key: '', description: '', access: 'open' });
  const reset = (s: Space | undefined) => {
    if (s)
      form.value = {
        name: s.name,
        key: s.key,
        description: s.description ?? '',
        access: s.access ?? 'open',
      };
  };
  watch(() => space.data.value, reset, { immediate: true });

  /** Only what differs from the saved space. */
  const changes = computed<SpaceChanges>(() => {
    const s = space.data.value;
    if (!s) return {};
    const f = form.value;
    const out: SpaceChanges = {};
    if (f.name.trim() !== s.name) out.name = f.name.trim();
    if (f.key.trim().toUpperCase() !== s.key) out.key = f.key.trim().toUpperCase();
    if (f.description.trim() !== (s.description ?? '')) out.description = f.description.trim();
    if (f.access !== s.access) out.access = f.access;
    return out;
  });
  const dirty = computed(() => Object.keys(changes.value).length > 0);

  const done = (s: Space) => {
    invalidateSpaces(qc);
    if (s.key !== toValue(key)) renamed(s);
  };
  const save = useMutation({
    mutationFn: (c: SpaceChanges) => spacesApi.update(toValue(org), toValue(key), c),
    onSuccess: done,
  });
  const archive = useMutation({
    mutationFn: (archived: boolean) => spacesApi.setArchived(toValue(org), toValue(key), archived),
    onSuccess: () => invalidateSpaces(qc),
  });
  const setLead = (id: string | null) => {
    if (id) save.mutate({ lead_user_id: id });
  };
  const error = computed(
    () => save.error.value?.message ?? archive.error.value?.message ?? space.error.value?.message,
  );

  return {
    space,
    canAdmin,
    form,
    dirty,
    error,
    save: () => save.mutate(changes.value),
    saving: computed(() => save.isPending.value),
    discard: () => reset(space.data.value),
    clearError: () => {
      save.reset();
      archive.reset();
    },
    setLead,
    archive,
  };
}
