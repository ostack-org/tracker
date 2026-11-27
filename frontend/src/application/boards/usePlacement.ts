// Where a new item lands: a board of the space and, on scrum boards, a sprint or
// the backlog. Boards pick up work through their filters; only sprints are assigned.
import { computed, ref, watch } from 'vue';
import { useSession } from '@/application/identity';
import { hiddenReason, type Candidate } from '@/domain/boards/visibility';
import { useBoard, useBoards, useSprints } from './queries';

export function usePlacement(
  org: () => string,
  space: () => string,
  initial: { board?: string; sprint?: string },
  item: () => Candidate,
) {
  const session = useSession();
  const boardId = ref(initial.board ?? ''),
    sprintId = ref(initial.sprint ?? '');
  const spaceBoards = useBoards(org, space);
  const picked = useBoard(org, boardId);
  const board = computed(() => (boardId.value ? picked.data.value : undefined));
  const boardOptions = computed(() => {
    const list = spaceBoards.data.value ?? [],
      b = board.value;
    // A board spanning several spaces may be homed elsewhere; keep it selectable.
    return b && !list.some((x) => x.id === b.id) && b.criteria.spaces?.includes(space())
      ? [...list, b]
      : list;
  });
  watch(space, () => {
    boardId.value = '';
    sprintId.value = '';
  });
  const sprints = useSprints(org, boardId, 'open', () => board.value?.type === 'scrum');
  const takesSprint = computed(() => board.value?.type === 'scrum' && item().level === 0);
  /** Why the new item would not show on the chosen board, if it wouldn't. */
  const hidden = computed(() =>
    board.value ? hiddenReason(board.value, item(), session.me?.user.id) : '',
  );
  /** The sprint to put the new item in, if any. */
  const targetSprint = () => (takesSprint.value && sprintId.value ? sprintId.value : null);
  return { boardId, sprintId, boardOptions, sprints, takesSprint, hidden, targetSprint };
}
