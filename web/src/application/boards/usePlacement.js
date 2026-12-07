// @ts-check
// Where a new item lands: a board of the space and, on scrum boards, a sprint or
// the backlog. Boards pick up work through their filters; only sprints are assigned.
import { computed, effect, signal } from '@ostack/core/reactive/index.js';
import { useSession } from '@/application/identity/index.js';
import { hiddenReason } from '@/domain/boards/visibility.js';
import { useBoard, useBoards, useSprints } from './queries.js';

/**
 * @param {() => string} org
 * @param {() => string} space
 * @param {{ board?: string, sprint?: string }} initial
 * @param {() => import('@/domain/boards/visibility.js').Candidate} item
 */
export function usePlacement(org, space, initial, item) {
  const session = useSession();
  const boardId = signal(initial.board ?? '');
  const sprintId = signal(initial.sprint ?? '');
  const spaceBoards = useBoards(org, space);
  const picked = useBoard(org, boardId);
  const board = computed(() => (boardId() ? picked.data() : undefined));
  const boardOptions = computed(() => {
    const list = spaceBoards.data() ?? [];
    const b = board();
    // A board spanning several spaces may be homed elsewhere; keep it selectable.
    return b && !list.some((x) => x.id === b.id) && b.criteria.spaces?.includes(space()) ? [...list, b] : list;
  });
  let first = true;
  effect(() => {
    space();
    if (first) return void (first = false);
    boardId.set('');
    sprintId.set('');
  });
  const sprints = useSprints(org, boardId, 'open', () => board()?.type === 'scrum');
  const takesSprint = computed(() => board()?.type === 'scrum' && item().level === 0);
  /** Why the new item would not show on the chosen board, if it wouldn't. */
  const hidden = computed(() => {
    const b = board();
    return b ? hiddenReason(b, item(), session.me()?.user.id) : '';
  });
  /** The sprint to put the new item in, if any. */
  const targetSprint = () => (takesSprint() && sprintId() ? sprintId() : null);
  return { boardId, sprintId, boardOptions, sprints, takesSprint, hidden, targetSprint };
}
