// @ts-check
// Adding a view to a space: a board of some type, or the Documents tab.
import { signal } from '@ostack/core/reactive/index.js';
import { mutation } from '@ostack/core/query/index.js';
import { navigate } from '@ostack/core/router/index.js';
import { useCreateBoard } from '@/application/boards/index.js';
import { useDocumentsTab } from '@/application/documents/index.js';

/** @typedef {import('@/domain/boards/types.js').BoardType | 'docs'} ViewType */

/**
 * @param {() => { org: string, space: string, spaceName: string | undefined }} at
 * @param {() => void} done
 */
export function useAddView(at, done) {
  const createBoard = useCreateBoard(() => at().org);
  const setDocumentsTab = useDocumentsTab(() => at().org, () => at().space);
  const form = signal(/** @type {{ name: string, type: ViewType, request: string }} */ ({ name: '', type: 'kanban', request: '' }));
  /** @param {Partial<{ name: string, type: ViewType, request: string }>} changes */
  const set = (changes) => form.set({ ...form.peek(), ...changes });
  const create = mutation({
    fn: async () => {
      const { type, name, request } = form.peek();
      if (type === 'docs') {
        await setDocumentsTab(true);
        return null;
      }
      const { space, spaceName } = at();
      return createBoard({
        name: name || `${spaceName ?? space} ${type === 'scrum' ? 'sprints' : 'board'}`,
        type,
        space,
        request: request || undefined,
      });
    },
    onSuccess: (board) => {
      done();
      const base = `/${at().org}/spaces/${at().space}`;
      if (!board) return navigate(`${base}/docs`);
      navigate(`${base}/boards/${board.id}${board.type === 'scrum' ? '/backlog' : ''}`);
    },
  });
  return { form, set, create };
}
