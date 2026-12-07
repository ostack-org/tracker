// @ts-check
// Adds an existing work item to the project by its key.
import { signal } from '@ostack/core/reactive/index.js';
import { invalidate } from '@ostack/core/query/index.js';
import { updateIssue } from '@/application/issues/index.js';
import { ApiError, errorMessage } from '@/shared/domain/errors.js';

/** @param {import('./usePlanEditor.js').PlanEditor} editor */
export function useAddWorkItem(editor) {
  const key = signal('');
  async function add() {
    const k = key.peek().trim().toUpperCase();
    if (!k) return;
    await editor.attempt(
      async () => {
        const id = editor.recordId();
        await updateIssue(editor.org(), k, { project: id });
        key.set('');
        await Promise.all([editor.refresh(), invalidate(['project-items', editor.org(), id]), invalidate(['issue', editor.org(), k])]);
      },
      (e) => (e instanceof ApiError && e.status === 404 ? `No work item ${k}` : errorMessage(e, 'Could not add it.')),
    );
  }
  return { key, add };
}
