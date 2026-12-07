// @ts-check
import { computed, read, signal, watch } from '@ostack/core/reactive/index.js';
import { mutation } from '@ostack/core/query/index.js';
import { canAdministerSpace } from '@/domain/spaces/space.js';
import { spacesApi } from '@/infrastructure/api/spaces/spacesApi.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { invalidateSpaces, useSpace } from './queries.js';

/**
 * @typedef {import('@/domain/spaces/types.js').Space} Space
 * @typedef {import('@/domain/spaces/types.js').SpaceChanges} SpaceChanges
 */

/**
 * A space's general settings: the form, saving it, archiving the space.
 * @param {import('./queries.js').Getter} org
 * @param {import('./queries.js').Getter} key
 * @param {(space: Space) => void} renamed
 */
export function useSpaceSettings(org, key, renamed) {
  const space = useSpace(org, key);
  const canAdmin = computed(() => canAdministerSpace(space.data()));
  const form = signal({ name: '', key: '', description: '', access: 'open' });
  /** @param {Space | undefined} s */
  const reset = (s) => {
    if (s) form.set({ name: s.name, key: s.key, description: s.description ?? '', access: s.access ?? 'open' });
  };
  watch(() => space.data(), reset, { immediate: true });
  /** @template {keyof ReturnType<typeof form>} K @param {K} field @param {ReturnType<typeof form>[K]} value */
  const set = (field, value) => form.update((f) => ({ ...f, [field]: value }));

  /** Only what differs from the saved space. */
  const changes = computed(() => {
    const s = space.data();
    /** @type {SpaceChanges} */
    const out = {};
    if (!s) return out;
    const f = form();
    if (f.name.trim() !== s.name) out.name = f.name.trim();
    if (f.key.trim().toUpperCase() !== s.key) out.key = f.key.trim().toUpperCase();
    if (f.description.trim() !== (s.description ?? '')) out.description = f.description.trim();
    if (f.access !== s.access) out.access = f.access;
    return out;
  });
  const dirty = computed(() => Object.keys(changes()).length > 0);

  const save = mutation({
    /** @param {SpaceChanges} c */
    fn: (c) => spacesApi.update(read(org), read(key), c),
    onSuccess: (s) => {
      invalidateSpaces();
      if (s.key !== read(key)) renamed(s);
    },
  });
  const archive = mutation({
    /** @param {boolean} archived */
    fn: (archived) => spacesApi.setArchived(read(org), read(key), archived),
    onSuccess: () => invalidateSpaces(),
  });
  /** @param {string | null} id */
  const setLead = (id) => {
    if (id) save.mutate({ lead_user_id: id });
  };
  const error = computed(() => {
    const e = save.error() ?? archive.error() ?? space.error();
    return e ? errorMessage(e) : '';
  });

  return {
    space,
    canAdmin,
    form,
    set,
    dirty,
    error,
    save: () => save.mutate(changes.peek()),
    saving: save.pending,
    discard: () => reset(space.data.peek()),
    clearError: () => {
      save.reset();
      archive.reset();
    },
    setLead,
    archive,
  };
}
