// Adds an existing work item to the project by its key.
import { useQueryClient } from '@tanstack/vue-query';
import { ref } from 'vue';
import { updateIssue } from '@/application/issues';
import { ApiError, errorMessage } from '@/shared/domain/errors';
import type { PlanEditor } from './usePlanEditor';

export function useAddWorkItem(editor: PlanEditor) {
  const qc = useQueryClient();
  const key = ref('');
  async function add() {
    const k = key.value.trim().toUpperCase();
    if (!k) return;
    await editor.attempt(
      async () => {
        const id = editor.recordId();
        await updateIssue(editor.org(), k, { project: id });
        key.value = '';
        await Promise.all([
          editor.refresh(),
          qc.invalidateQueries({ queryKey: ['project-items', editor.org(), id] }),
          qc.invalidateQueries({ queryKey: ['issue', editor.org(), k] }),
        ]);
      },
      (e) =>
        e instanceof ApiError && e.status === 404
          ? `No work item ${k}`
          : errorMessage(e, 'Could not add it.'),
    );
  }
  return { key, add };
}
