// @ts-check
// Editing one project or initiative in place.
import { effect, signal } from '@ostack/core/reactive/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { projectApi } from '@/infrastructure/api/projects/projectApi.js';
import { refreshPlans } from './queries.js';

/** @typedef {ReturnType<typeof usePlanEditor>} PlanEditor */

/**
 * @param {import('@/domain/projects/types.js').PlanKind} kind
 * @param {() => string} org
 * @param {() => string} id
 * @param {() => import('@/domain/projects/types.js').Project | import('@/domain/projects/types.js').Initiative | undefined} record
 */
export function usePlanEditor(kind, org, id, record) {
  const recordId = () => record()?.id ?? id();
  const refresh = () => refreshPlans(org());
  const error = signal('');
  /**
   * Runs a change, then refreshes; reports a failure on the page.
   * @param {() => Promise<unknown>} change
   * @param {string | ((e: unknown) => string)} failure
   */
  async function attempt(change, failure) {
    error.set('');
    try {
      await change();
      return true;
    } catch (e) {
      error.set(typeof failure === 'string' ? errorMessage(e, failure) : failure(e));
      return false;
    }
  }
  /** @param {Record<string, unknown>} changes */
  const save = (changes) =>
    attempt(async () => {
      await projectApi.update(org(), kind, recordId(), changes);
      await refresh();
    }, 'Could not save.');

  const name = signal('');
  const summary = signal('');
  const description = signal('');
  effect(() => {
    const v = record();
    if (v) {
      name.set(v.name);
      summary.set(v.summary ?? '');
      description.set(v.description ?? '');
    }
  });
  const current = () => /** @type {NonNullable<ReturnType<typeof record>>} */ (record());
  const saveName = () => {
    const t = name.peek().trim();
    if (!t) name.set(current().name);
    else if (t !== current().name) save({ name: t });
  };
  const saveSummary = () => {
    if (summary.peek().trim() !== (current().summary ?? '')) save({ summary: summary.peek().trim() || null });
  };
  const saveDescription = () => {
    if (description.peek() !== (current().description ?? '')) save({ description: description.peek() || null });
  };

  async function remove() {
    await projectApi.remove(org(), kind, recordId());
    await refresh();
  }
  return { org, recordId, refresh, error, attempt, save, name, summary, description, saveName, saveSummary, saveDescription, remove };
}
