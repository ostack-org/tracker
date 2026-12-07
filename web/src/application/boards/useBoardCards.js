// @ts-check
// One board: its cards as filtered, and moving them between columns.
import { computed, signal } from '@ostack/core/reactive/index.js';
import { invalidate, mutation, setQueryData } from '@ostack/core/query/index.js';
import { useCardFilter, useIssueConfig } from '@/application/issues/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { atLeast } from '@/shared/domain/permission.js';
import { neighbours, place, staysPut } from '@/domain/boards/placement.js';
import { boardApi } from '@/infrastructure/api/boards/boardApi.js';
import { useBoard, useCards } from './queries.js';

/** @param {() => string} org @param {() => string} id @param {() => string} space */
export function useBoardCards(org, id, space) {
  const board = useBoard(org, id);
  const cards = useCards(org, id);
  const config = useIssueConfig(org, () => board.data()?.space ?? space());
  const canEdit = computed(() => atLeast(board.data()?.permission, 'edit'));
  const canAdmin = computed(() => atLeast(board.data()?.permission, 'admin'));
  const all = computed(() => cards.data()?.cards ?? []);
  const filter = useCardFilter(all);
  const visible = computed(() => all().filter(filter.match));
  const sprint = computed(() => cards.data()?.sprint);

  const error = signal('');
  const moving = mutation({
    /** @param {{ issue: string, column: string, before?: string, after?: string }} v */
    fn: (v) => boardApi.move(org(), id(), v),
    onError: (e) => error.set(errorMessage(e)),
    onSettled: () => {
      invalidate(['cards', org(), id()]);
      invalidate(['issue', org()]);
    },
  });
  /** Moves a card to `index` of a column's cards as shown. @param {string} key @param {string} column @param {import('@/domain/issues/types.js').Card[]} shown @param {number} index */
  function move(key, column, shown, index) {
    const card = all.peek().find((c) => c.key === key);
    if (!card) return;
    const pos = neighbours(shown, index);
    if (card.column_id === column && staysPut(shown, key, index)) return;
    error.set('');
    setQueryData(
      ['cards', org(), id()],
      (/** @type {import('@/domain/boards/types.js').Cards | undefined} */ old) =>
        old && { ...old, cards: place(old.cards, { ...card, column_id: column }, pos) },
    );
    moving.mutate({ issue: key, column, ...pos });
  }
  return { board, cards, config, canEdit, canAdmin, all, filter, visible, sprint, error, move };
}
