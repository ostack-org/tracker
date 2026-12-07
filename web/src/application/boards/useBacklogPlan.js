// @ts-check
// A board's backlog: its sprints and unplanned work, and what moves between them.
import { computed, signal } from '@ostack/core/reactive/index.js';
import { invalidate, mutation, setQueryData } from '@ostack/core/query/index.js';
import { countByCategory } from '@/domain/issues/index.js';
import { useCardFilter } from '@/application/issues/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { atLeast } from '@/shared/domain/permission.js';
import { moveInBacklog, neighbours, staysPut } from '@/domain/boards/placement.js';
import { boardApi } from '@/infrastructure/api/boards/boardApi.js';
import { useBacklog, useBoard } from './queries.js';

/**
 * @typedef {import('@/domain/issues/types.js').Card} Card
 * @typedef {import('@/domain/boards/types.js').Sprint} Sprint
 * @typedef {{ id: string, sprint: Sprint | null, all: Card[], cards: Card[], counts: ReturnType<typeof countByCategory> }} BacklogList
 */

/** @param {() => string} org @param {() => string} id */
export function useBacklogPlan(org, id) {
  const board = useBoard(org, id);
  const backlog = useBacklog(org, id);
  const canEdit = computed(() => atLeast(board.data()?.permission, 'edit'));
  const canAdmin = computed(() => atLeast(board.data()?.permission, 'admin'));
  const allCards = computed(() => [
    ...(backlog.data()?.sprints.flatMap((s) => s.cards) ?? []),
    ...(backlog.data()?.backlog ?? []),
  ]);
  const filter = useCardFilter(allCards);
  /** @param {string} listId @param {Sprint | null} sprint @param {Card[]} all @returns {BacklogList} */
  const list = (listId, sprint, all) => ({
    id: listId,
    sprint,
    all,
    cards: all.filter(filter.match),
    counts: countByCategory(all),
  });
  const lists = computed(() => [
    ...(backlog.data()?.sprints ?? []).map((s) => list(s.sprint.id, s.sprint, s.cards)),
    list('backlog', null, backlog.data()?.backlog ?? []),
  ]);
  /** @param {string} listId */
  const cardsOf = (listId) => lists().find((l) => l.id === listId)?.cards ?? [];
  const hasActive = computed(() => !!backlog.data()?.sprints.some((s) => s.sprint.state === 'active'));

  const error = signal('');
  const refresh = () => {
    invalidate(['backlog', org(), id()]);
    invalidate(['cards']);
  };
  /** @param {unknown} e */
  const fail = (e) => {
    error.set(errorMessage(e));
    refresh();
  };

  // Moving changes sprint membership if needed, then the rank.
  const moving = mutation({
    /** @param {{ key: string, from: string, to: string } & import('@/domain/boards/placement.js').Position} v */
    fn: async (v) => {
      if (v.from !== v.to) {
        if (v.to === 'backlog') await boardApi.moveToBacklog(org(), id(), [v.key]);
        else await boardApi.moveToSprint(org(), v.to, [v.key]);
      }
      if (v.before || v.after) await boardApi.rank(org(), [v.key], v);
    },
    onError: fail,
    onSettled: refresh,
  });
  /** Moves a card to `index` of a list's cards as shown. @param {string} key @param {string} from @param {string} to @param {number} index */
  function move(key, from, to, index) {
    const shown = cardsOf(to);
    if (from === to && staysPut(shown, key, index)) return;
    const pos = neighbours(shown, index);
    error.set('');
    setQueryData(['backlog', org(), id()], (/** @type {import('@/domain/boards/types.js').Backlog | undefined} */ old) => old && moveInBacklog(old, key, to, pos));
    moving.mutate({ key, from, to, ...pos });
  }

  const createSprint = mutation({ fn: () => boardApi.createSprint(org(), id()), onSuccess: refresh, onError: fail });
  const deleteSprint = mutation({ fn: (/** @type {string} */ sprint) => boardApi.deleteSprint(org(), sprint), onSuccess: refresh, onError: fail });

  return { board, backlog, canEdit, canAdmin, filter, lists, cardsOf, hasActive, error, refresh, fail, move, createSprint, deleteSprint };
}
