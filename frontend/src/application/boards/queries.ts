import { useQuery } from '@tanstack/vue-query';
import { computed, type MaybeRefOrGetter, toValue } from 'vue';
import { boardApi } from '@/infrastructure/api/boards/boardApi';

type Source = MaybeRefOrGetter<string>;

/** An organization's boards, or one space's. */
export function useBoards(org: Source, space?: Source) {
  return useQuery({
    queryKey: computed(() => ['boards', toValue(org), toValue(space) ?? '']),
    queryFn: () => boardApi.list(toValue(org), toValue(space)),
  });
}
export function useBoard(org: Source, id: Source) {
  return useQuery({
    queryKey: computed(() => ['board', toValue(org), toValue(id)]),
    queryFn: () => boardApi.get(toValue(org), toValue(id)),
    enabled: computed(() => !!toValue(id)),
  });
}
export function useCards(org: Source, id: Source) {
  return useQuery({
    queryKey: computed(() => ['cards', toValue(org), toValue(id)]),
    queryFn: () => boardApi.cards(toValue(org), toValue(id)),
  });
}
export function useBacklog(org: Source, id: Source) {
  return useQuery({
    queryKey: computed(() => ['backlog', toValue(org), toValue(id)]),
    queryFn: () => boardApi.backlog(toValue(org), toValue(id)),
  });
}
/** A board's sprints: those still open, or only the ones not started. */
export function useSprints(
  org: Source,
  board: Source,
  which: 'open' | 'future',
  enabled: MaybeRefOrGetter<boolean>,
) {
  return useQuery({
    queryKey: computed(() => ['sprints', toValue(org), toValue(board), which]),
    queryFn: () =>
      boardApi.sprints(toValue(org), toValue(board), which === 'open' ? 'active,future' : 'future'),
    enabled: computed(() => toValue(enabled)),
  });
}
