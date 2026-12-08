// @ts-check
// Creating a sprint, starting one, or editing its name, goal and dates.
import { signal } from '@ostack/core/reactive/index.js';
import { invalidate, mutation } from '@ostack/core/query/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { sprintDays, sprintPeriod } from '@/domain/boards/sprint.js';
import { boardApi } from '@/infrastructure/api/boards/boardApi.js';

/**
 * @typedef {import('@/domain/boards/types.js').Sprint} Sprint
 * @typedef {'create' | 'start' | 'edit'} SprintFormMode
 */

/**
 * @param {() => string} org
 * @param {() => string} board
 * @param {() => Sprint[]} planned the board's open sprints, to plan a new one after them
 * @param {{ saved: () => void, started: () => void, error: (message: string) => void }} on
 */
export function useSprintForm(org, board, planned, on) {
  const mode = signal(/** @type {SprintFormMode | null} */ (null));
  const sprint = signal(/** @type {Sprint | null} */ (null));
  const form = signal({ name: '', goal: '', start: '', end: '' });

  /** @param {SprintFormMode} m @param {Sprint | null} s */
  function show(m, s) {
    sprint.set(s);
    form.set({ name: s?.name ?? '', goal: s?.goal ?? '', ...sprintDays(s, planned(), new Date()) });
    mode.set(m);
  }

  const save = mutation({
    fn: async () => {
      const m = mode.peek();
      const s = sprint.peek();
      const f = form.peek();
      const period = sprintPeriod(f.start, f.end);
      if (m === 'create' || !s) {
        await boardApi.createSprint(org(), board(), { ...(f.name.trim() ? { name: f.name } : {}), goal: f.goal, ...period });
        return;
      }
      const changes = {
        ...(f.name !== s.name ? { name: f.name } : {}),
        ...(f.goal !== (s.goal ?? '') ? { goal: f.goal } : {}),
        ...(m === 'edit' && s.start_at !== period.start_at ? { start_at: period.start_at } : {}),
        ...(m === 'edit' && s.end_at !== period.end_at ? { end_at: period.end_at } : {}),
      };
      if (Object.keys(changes).length) await boardApi.updateSprint(org(), s.id, changes);
      if (m === 'start') await boardApi.startSprint(org(), s.id, period);
    },
    onSuccess: () => {
      const started = mode.peek() === 'start';
      mode.set(null);
      on.saved();
      if (started) {
        invalidate(['boards']); // the sidebar's sprint shortcuts
        on.started();
      }
    },
    onError: (e) => on.error(errorMessage(e)),
  });

  return {
    mode,
    sprint,
    form,
    save,
    create: () => show('create', null),
    /** @param {Sprint} s @param {boolean} [edit] */
    open: (s, edit = false) => show(edit ? 'edit' : 'start', s),
    close: () => mode.set(null),
  };
}
