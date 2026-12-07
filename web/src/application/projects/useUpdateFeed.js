// @ts-check
// Status updates: a health call and a short write-up.
import { signal } from '@ostack/core/reactive/index.js';
import { invalidate } from '@ostack/core/query/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { projectApi } from '@/infrastructure/api/projects/projectApi.js';
import { useUpdates } from './queries.js';

/**
 * @param {() => string} org
 * @param {import('@/domain/projects/types.js').PlanKind} kind
 * @param {() => string} id
 */
export function useUpdateFeed(org, kind, id) {
  const updates = useUpdates(org, kind, id);
  const writing = signal(false);
  const health = signal(/** @type {import('@/domain/projects/types.js').Health} */ ('on_track'));
  const body = signal('');
  const error = signal('');
  const busy = signal(false);
  const refresh = () =>
    Promise.all([
      invalidate(['updates', org(), kind, id()]),
      invalidate([kind === 'projects' ? 'project' : 'initiative', org()]),
      invalidate([kind, org()]),
    ]);
  async function submit() {
    error.set('');
    busy.set(true);
    try {
      await projectApi.postUpdate(org(), kind, id(), { health: health.peek(), body: body.peek() });
      body.set('');
      writing.set(false);
      await refresh();
    } catch (e) {
      error.set(errorMessage(e, 'Could not post the update.'));
    } finally {
      busy.set(false);
    }
  }
  /** @param {string} update */
  async function remove(update) {
    await projectApi.removeUpdate(org(), update);
    await refresh();
  }
  return { updates, writing, health, body, error, busy, submit, remove };
}
