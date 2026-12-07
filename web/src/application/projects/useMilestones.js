// @ts-check
import { signal } from '@ostack/core/reactive/index.js';
import { invalidate } from '@ostack/core/query/index.js';
import { projectApi } from '@/infrastructure/api/projects/projectApi.js';

/** @typedef {ReturnType<typeof useMilestones>} Milestones */

/** @param {import('./usePlanEditor.js').PlanEditor} editor */
export function useMilestones(editor) {
  const editing = signal(/** @type {string | null} */ (null)); // milestone id, or 'new'
  const draft = signal({ name: '', target_date: '' });
  /** @param {import('@/domain/projects/types.js').Milestone} [m] */
  function edit(m) {
    editing.set(m?.id ?? 'new');
    draft.set({ name: m?.name ?? '', target_date: m?.target_date ?? '' });
  }
  const cancel = () => editing.set(null);
  async function save() {
    const d = draft.peek();
    if (!d.name.trim()) return;
    const body = { name: d.name.trim(), target_date: d.target_date || null };
    await editor.attempt(async () => {
      const at = editing.peek();
      if (at === 'new') await projectApi.createMilestone(editor.org(), editor.recordId(), body);
      else await projectApi.updateMilestone(editor.org(), editor.recordId(), /** @type {string} */ (at), body);
      editing.set(null);
      await editor.refresh();
    }, 'Could not save the milestone.');
  }
  /** @param {string} id */
  async function remove(id) {
    await projectApi.removeMilestone(editor.org(), editor.recordId(), id);
    await Promise.all([editor.refresh(), invalidate(['project-items', editor.org()])]);
  }
  return { editing, draft, edit, cancel, save, remove };
}
