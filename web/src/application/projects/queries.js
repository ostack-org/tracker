// @ts-check
import { read } from '@ostack/core/reactive/index.js';
import { invalidate, query } from '@ostack/core/query/index.js';
import { projectApi } from '@/infrastructure/api/projects/projectApi.js';

/** @typedef {import('@ostack/core/reactive/signals.js').MaybeGetter<string>} Source */

/** @param {Source} org */
export function useProjects(org) {
  return query({ key: () => ['projects', read(org), ''], fn: () => projectApi.list(read(org)) });
}
/** @param {Source} org @param {Source} id */
export function useProject(org, id) {
  return query({ key: () => ['project', read(org), read(id)], fn: () => projectApi.get(read(org), read(id)) });
}
/** The key and fetcher of a project's work items. @param {string} org @param {string} id */
export const itemsQuery = (org, id) => ({ key: ['project-items', org, id], fn: () => projectApi.items(org, id) });

/** @param {Source} org */
export function useInitiatives(org) {
  return query({ key: () => ['initiatives', read(org)], fn: () => projectApi.initiatives(read(org)) });
}
/** @param {Source} org @param {Source} id */
export function useInitiative(org, id) {
  return query({ key: () => ['initiative', read(org), read(id)], fn: () => projectApi.initiative(read(org), read(id)) });
}
/** @param {Source} org @param {import('@/domain/projects/types.js').PlanKind} kind @param {Source} id */
export function useUpdates(org, kind, id) {
  return query({ key: () => ['updates', read(org), kind, read(id)], fn: () => projectApi.updates(read(org), kind, read(id)) });
}
/** Projects and initiatives show each other, so a change refreshes both. @param {string} org */
export const refreshPlans = (org) =>
  Promise.all(['project', 'projects', 'initiative', 'initiatives'].map((k) => invalidate([k, org])));
