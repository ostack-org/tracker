// A board's backlog: its sprints and unplanned work, and what moves between them.
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import { computed, ref } from 'vue';
import { countByCategory, type Card } from '@/domain/issues';
import { useCardFilter } from '@/application/issues';
import { errorMessage } from '@/shared/domain/errors';
import { atLeast } from '@/shared/domain/permission';
import { moveInBacklog, neighbours, staysPut, type Position } from '@/domain/boards/placement';
import type { Backlog, Sprint } from '@/domain/boards/types';
import { boardApi } from '@/infrastructure/api/boards/boardApi';
import { useBacklog, useBoard } from './queries';

export interface BacklogList {
  id: string;
  sprint: Sprint | null;
  all: Card[];
  cards: Card[];
  counts: ReturnType<typeof countByCategory>;
}

export function useBacklogPlan(org: () => string, id: () => string) {
  const qc = useQueryClient();
  const board = useBoard(org, id);
  const backlog = useBacklog(org, id);
  const canEdit = computed(() => atLeast(board.data.value?.permission, 'edit'));
  const canAdmin = computed(() => atLeast(board.data.value?.permission, 'admin'));
  const allCards = computed(() => [
    ...(backlog.data.value?.sprints.flatMap((s) => s.cards) ?? []),
    ...(backlog.data.value?.backlog ?? []),
  ]);
  const filter = useCardFilter(allCards);
  const list = (listId: string, sprint: Sprint | null, all: Card[]): BacklogList => ({
    id: listId,
    sprint,
    all,
    cards: all.filter(filter.match),
    counts: countByCategory(all),
  });
  const lists = computed(() => [
    ...(backlog.data.value?.sprints ?? []).map((s) => list(s.sprint.id, s.sprint, s.cards)),
    list('backlog', null, backlog.data.value?.backlog ?? []),
  ]);
  const cardsOf = (listId: string) => lists.value.find((l) => l.id === listId)?.cards ?? [];
  const hasActive = computed(
    () => !!backlog.data.value?.sprints.some((s) => s.sprint.state === 'active'),
  );

  const error = ref('');
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['backlog', org(), id()] });
    qc.invalidateQueries({ queryKey: ['cards'] });
  };
  const fail = (e: unknown) => {
    error.value = errorMessage(e);
    refresh();
  };

  // Moving changes sprint membership if needed, then the rank.
  const mutation = useMutation({
    mutationFn: async (v: { key: string; from: string; to: string } & Position) => {
      if (v.from !== v.to) {
        if (v.to === 'backlog') await boardApi.moveToBacklog(org(), id(), [v.key]);
        else await boardApi.moveToSprint(org(), v.to, [v.key]);
      }
      if (v.before || v.after) await boardApi.rank(org(), [v.key], v);
    },
    onError: fail,
    onSettled: refresh,
  });
  /** Moves a card to `index` of a list's cards as shown. */
  function move(key: string, from: string, to: string, index: number) {
    const shown = cardsOf(to);
    if (from === to && staysPut(shown, key, index)) return;
    const pos = neighbours(shown, index);
    error.value = '';
    qc.setQueryData<Backlog>(
      ['backlog', org(), id()],
      (old) => old && moveInBacklog(old, key, to, pos),
    );
    mutation.mutate({ key, from, to, ...pos });
  }

  const createSprint = useMutation({
    mutationFn: () => boardApi.createSprint(org(), id()),
    onSuccess: refresh,
    onError: fail,
  });
  const deleteSprint = useMutation({
    mutationFn: (sprint: string) => boardApi.deleteSprint(org(), sprint),
    onSuccess: refresh,
    onError: fail,
  });

  return {
    board,
    backlog,
    canEdit,
    canAdmin,
    filter,
    lists,
    cardsOf,
    hasActive,
    error,
    refresh,
    fail,
    move,
    createSprint,
    deleteSprint,
  };
}
