// @ts-check
import { read } from '@ostack/core/reactive/index.js';
import { invalidate, mutation } from '@ostack/core/query/index.js';
import { spacesApi } from '@/infrastructure/api/spaces/spacesApi.js';
import { invalidateSpaces } from './queries.js';

/** Joining and leaving spaces by yourself. @param {import('./queries.js').Getter} org */
export function useMembership(org) {
  const changed = () => {
    invalidateSpaces();
    invalidate(['space-members']);
  };
  const join = mutation({
    /** @param {string} key */
    fn: (key) => spacesApi.join(read(org), key),
    onSuccess: changed,
  });
  const leave = mutation({
    /** @param {string} key */
    fn: (key) => spacesApi.leave(read(org), key),
    onSuccess: changed,
  });
  return { join, leave };
}
