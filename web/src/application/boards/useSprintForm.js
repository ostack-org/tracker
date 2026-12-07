// @ts-check
// Starting a sprint, or editing its name and goal.
import { signal } from '@ostack/core/reactive/index.js';
import { mutation } from '@ostack/core/query/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { sprintPeriod } from '@/domain/boards/sprint.js';
import { boardApi } from '@/infrastructure/api/boards/boardApi.js';

/**
 * @param {() => string} org
 * @param {{ saved: () => void, started: () => void, error: (message: string) => void }} on
 */
export function useSprintForm(org, on) {
  const sprint = signal(/** @type {import('@/domain/boards/types.js').Sprint | null} */ (null));
  const editing = signal(false);
  const form = signal({ name: '', goal: '', weeks: 2 });
  /** @param {import('@/domain/boards/types.js').Sprint} s @param {boolean} [edit] */
  function open(s, edit = false) {
    sprint.set(s);
    editing.set(edit);
    form.set({ name: s.name, goal: s.goal ?? '', weeks: 2 });
  }
  const save = mutation({
    fn: async () => {
      const s = /** @type {import('@/domain/boards/types.js').Sprint} */ (sprint.peek());
      const f = form.peek();
      if (f.name !== s.name || f.goal !== (s.goal ?? '')) await boardApi.updateSprint(org(), s.id, { name: f.name, goal: f.goal });
      if (editing.peek()) return;
      await boardApi.startSprint(org(), s.id, sprintPeriod(new Date(), f.weeks));
    },
    onSuccess: () => {
      const wasEdit = editing.peek();
      sprint.set(null);
      on.saved();
      if (!wasEdit) on.started();
    },
    onError: (e) => on.error(errorMessage(e)),
  });
  return { sprint, editing, form, save, open, close: () => sprint.set(null) };
}
