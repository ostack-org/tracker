// @ts-check
import { read } from '@ostack/core/reactive/index.js';
import { query } from '@ostack/core/query/index.js';
import { boardApi } from '@/infrastructure/api/boards/boardApi.js';

/** @typedef {import('@ostack/core/reactive/signals.js').MaybeGetter<string>} Source */

/** An organization's boards, or one space's. @param {Source} org @param {Source} [space] */
export function useBoards(org, space) {
  return query({
    key: () => ['boards', read(org), (space && read(space)) ?? ''],
    fn: () => boardApi.list(read(org), space ? read(space) : undefined),
  });
}
/** @param {Source} org @param {Source} id */
export function useBoard(org, id) {
  return query({
    key: () => ['board', read(org), read(id)],
    fn: () => boardApi.get(read(org), read(id)),
    enabled: () => !!read(id),
  });
}
/** @param {Source} org @param {Source} id */
export function useCards(org, id) {
  return query({ key: () => ['cards', read(org), read(id)], fn: () => boardApi.cards(read(org), read(id)) });
}
/** @param {Source} org @param {Source} id */
export function useBacklog(org, id) {
  return query({ key: () => ['backlog', read(org), read(id)], fn: () => boardApi.backlog(read(org), read(id)) });
}
/**
 * A board's sprints: those still open, or only the ones not started.
 * @param {Source} org
 * @param {Source} board
 * @param {'open' | 'future'} which
 * @param {() => boolean} enabled
 */
export function useSprints(org, board, which, enabled) {
  return query({
    key: () => ['sprints', read(org), read(board), which],
    fn: () => boardApi.sprints(read(org), read(board), which === 'open' ? 'active,future' : 'future'),
    enabled,
  });
}
