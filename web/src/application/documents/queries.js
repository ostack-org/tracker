// @ts-check
import { read } from '@/shared/reactive/index.js';
import { query } from '@/shared/query/index.js';
import { documentApi } from '@/infrastructure/api/documents/documentApi.js';

/** @typedef {import('@/shared/reactive/signals.js').MaybeGetter<string>} Source */

/** @param {string} org @param {string} space */
export const docTreeKey = (org, space) => ['docs', org, space];
/** @param {string} org @param {string} space @param {string} id */
export const docKey = (org, space, id) => ['doc', org, space, id];

/** @param {Source} org @param {Source} space */
export function useDocTree(org, space) {
  return query({
    key: () => docTreeKey(read(org), read(space)),
    fn: () => documentApi.tree(read(org), read(space)),
  });
}
/** Loaded once: the editor holds the text from then on. @param {Source} org @param {Source} space @param {Source} id */
export function useDoc(org, space, id) {
  return query({
    key: () => docKey(read(org), read(space), read(id)),
    fn: () => documentApi.get(read(org), read(space), read(id)),
    staleTime: Infinity,
  });
}
