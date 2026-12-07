// @ts-check
import { read } from '@ostack/core/reactive/index.js';
import { fetchQuery, invalidate, query } from '@ostack/core/query/index.js';
import { spacesApi } from '@/infrastructure/api/spaces/spacesApi.js';

/** @typedef {import('@ostack/core/reactive/signals.js').MaybeGetter<string>} Getter */

/** @param {Getter} org */
export function useSpaces(org) {
  return query({ key: () => ['spaces', read(org)], fn: () => spacesApi.list(read(org)) });
}
/** The spaces list outside a component, through the same cache as useSpaces. @param {string} org */
export function fetchSpaces(org) {
  return fetchQuery({ key: ['spaces', org], fn: () => spacesApi.list(org) });
}
/** @param {Getter} org @param {Getter} key */
export function useSpace(org, key) {
  return query({
    key: () => ['space', read(org), read(key)],
    fn: () => spacesApi.get(read(org), read(key)),
    enabled: () => !!read(key),
  });
}
/** Call after anything that changes a space or the list of spaces. */
export function invalidateSpaces() {
  invalidate(['space']);
  invalidate(['spaces']);
}
