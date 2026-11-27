// One board: its cards as filtered, and moving them between columns.
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import { computed, ref } from 'vue';
import { useCardFilter, useIssueConfig } from '@/application/issues';
import { errorMessage } from '@/shared/domain/errors';
import { atLeast } from '@/shared/domain/permission';
import { neighbours, place, staysPut } from '@/domain/boards/placement';
import type { Cards } from '@/domain/boards/types';
import { boardApi } from '@/infrastructure/api/boards/boardApi';
import { useBoard, useCards } from './queries';
import type { Card } from '@/domain/issues';

export function useBoardCards(org: () => string, id: () => string, space: () => string) {
  const qc = useQueryClient();
  const board = useBoard(org, id);
  const cards = useCards(org, id);
  const config = useIssueConfig(org, () => board.data.value?.space ?? space());
  const canEdit = computed(() => atLeast(board.data.value?.permission, 'edit'));
  const canAdmin = computed(() => atLeast(board.data.value?.permission, 'admin'));
  const all = computed(() => cards.data.value?.cards ?? []);
  const filter = useCardFilter(all);
  const visible = computed(() => all.value.filter(filter.match));
  const sprint = computed(() => cards.data.value?.sprint);

  const error = ref('');
  const mutation = useMutation({
    mutationFn: (v: { issue: string; column: string; before?: string; after?: string }) =>
      boardApi.move(org(), id(), v),
    onError: (e) => {
      error.value = errorMessage(e);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['cards', org(), id()] });
      qc.invalidateQueries({ queryKey: ['issue', org()] });
    },
  });
  /** Moves a card to `index` of a column's cards as shown. */
  function move(key: string, column: string, shown: Card[], index: number) {
    const card = all.value.find((c) => c.key === key);
    if (!card) return;
    const pos = neighbours(shown, index);
    if (card.column_id === column && staysPut(shown, key, index)) return;
    error.value = '';
    qc.setQueryData<Cards>(
      ['cards', org(), id()],
      (old) => old && { ...old, cards: place(old.cards, { ...card, column_id: column }, pos) },
    );
    mutation.mutate({ issue: key, column, ...pos });
  }
  return { board, cards, config, canEdit, canAdmin, all, filter, visible, sprint, error, move };
}
