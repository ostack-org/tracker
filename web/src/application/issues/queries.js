// @ts-check
import { read } from '@ostack/core/reactive/index.js';
import { query } from '@ostack/core/query/index.js';
import { configApi } from '@/infrastructure/api/issues/configApi.js';
import { issueApi } from '@/infrastructure/api/issues/issueApi.js';

/**
 * @typedef {import('@ostack/core/reactive/signals.js').MaybeGetter<string>} Source
 * @typedef {import('@ostack/core/reactive/signals.js').MaybeGetter<string | null>} KeySource
 * @typedef {import('@/domain/issues/types.js').Criteria} Criteria
 */

/**
 * A query about one work item, idle until there is a key.
 * @template T
 * @param {string} name
 * @param {Source} org
 * @param {KeySource} key
 * @param {(org: string, key: string) => Promise<T>} fetch
 */
function useItemQuery(name, org, key, fetch) {
  return query({
    key: () => [name, read(org), read(key)],
    enabled: () => !!read(key),
    fn: () => fetch(read(org), /** @type {string} */ (read(key))),
  });
}
/** @param {Source} org @param {KeySource} key */
export function useIssue(org, key) {
  return {
    issue: useItemQuery('issue', org, key, issueApi.get),
    transitions: useItemQuery('transitions', org, key, issueApi.transitions),
    comments: useItemQuery('comments', org, key, issueApi.comments),
    links: useItemQuery('links', org, key, issueApi.links),
  };
}
/** @param {Source} org @param {KeySource} key */
export const useHistory = (org, key) => useItemQuery('history', org, key, issueApi.history);

/** @param {Source} org @param {Source} space */
export function useIssueConfig(org, space) {
  return query({
    key: () => ['issue-config', read(org), read(space)],
    fn: () => configApi.issueConfig(read(org), read(space)),
    staleTime: 300_000,
  });
}
/**
 * What work items show: a space's layout, or the organization's template without one.
 * @param {Source} org @param {Source} space
 */
export function useLayout(org, space) {
  return query({
    key: () => ['layout', read(org), read(space)],
    fn: () => configApi.layout(read(org), read(space)),
    staleTime: 300_000,
  });
}
/** @param {Source} org */
export function useLinkTypes(org) {
  return query({
    key: () => ['link-types', read(org)],
    fn: () => configApi.linkTypes(read(org)),
    staleTime: 300_000,
  });
}
/** @param {Source} org @param {import('@ostack/core/reactive/signals.js').MaybeGetter<Criteria>} criteria @param {number} [max] */
export function useSearch(org, criteria, max = 500) {
  return query({
    key: () => ['issues', 'search', read(org), read(criteria), max],
    fn: () => issueApi.searchAll(read(org), read(criteria), max),
  });
}
