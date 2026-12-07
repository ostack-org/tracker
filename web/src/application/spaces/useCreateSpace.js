// @ts-check
import { signal } from '@ostack/core/reactive/index.js';
import { invalidate, mutation } from '@ostack/core/query/index.js';
import { suggestKey } from '@/domain/spaces/space.js';
import { spacesApi } from '@/infrastructure/api/spaces/spacesApi.js';

/**
 * The new-space form: the key follows the name until someone types one.
 * @param {() => string} org
 * @param {(space: import('@/domain/spaces/types.js').Space) => void} created
 */
export function useCreateSpace(org, created) {
  const form = signal({ name: '', key: '', access: 'open' });
  let keyTouched = false;
  /** @param {string} name */
  const setName = (name) => form.update((f) => ({ ...f, name, key: keyTouched ? f.key : suggestKey(name) }));
  /** @param {string} key */
  const setKey = (key) => {
    keyTouched = true;
    form.update((f) => ({ ...f, key }));
  };
  /** @param {string} access */
  const setAccess = (access) => form.update((f) => ({ ...f, access }));
  const create = mutation({
    fn: () => {
      const f = form.peek();
      return spacesApi.create(org(), { ...f, key: f.key.toUpperCase() });
    },
    onSuccess: (space) => {
      invalidate(['spaces']);
      created(space);
    },
  });
  return { form, setName, setKey, setAccess, create };
}
