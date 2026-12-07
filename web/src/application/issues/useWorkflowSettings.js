// @ts-check
// Defining workflows, and in a space picking the one each work type follows.
import { query } from '@ostack/core/query/index.js';
import { workflowPayload } from '@/domain/issues/workflows.js';
import { configApi } from '@/infrastructure/api/issues/configApi.js';
import { workflowApi } from '@/infrastructure/api/issues/workflowApi.js';

/**
 * @typedef {import('@/domain/issues/workflows.js').WorkflowDraft} WorkflowDraft
 * @typedef {import('@/domain/issues/workflows.js').WorkflowScheme} WorkflowScheme
 * @typedef {import('@/domain/issues/types.js').Category} Category
 * @typedef {ReturnType<typeof useWorkflowSettings>} WorkflowSettings
 */

/** @param {import('./useWorkSettings.js').WorkSettings} settings */
export function useWorkflowSettings(settings) {
  const { org, space, act } = settings;
  const list = query({
    key: () => ['workflows', org(), space() ?? ''],
    fn: () => workflowApi.list(org(), space() ?? ''),
  });
  /** Workflows this scope can change: in a space only its own. @param {{ space: string | null }} w */
  const editable = (w) => settings.canWrite() && (space() ? w.space === space() : w.space === null);

  return {
    list,
    editable,
    /** @param {WorkflowDraft} d */
    save(d) {
      const body = workflowPayload(d, space());
      return act(() => (d.id ? workflowApi.save(org(), d.id, body) : workflowApi.create(org(), body)));
    },
    /**
     * Adds a status to the scope's statuses and returns its id, or null when refused.
     * @param {string} name
     * @param {Category} category
     * @returns {Promise<string | null>}
     */
    async createStatus(name, category) {
      /** @type {string | null} */
      let id = null;
      await act(async () => {
        const made = /** @type {{ id: string }} */ (await configApi.create(org(), 'statuses', { space: space(), name, category }));
        id = made.id;
      });
      return id;
    },
    /** @param {string} id */
    remove: (id) => act(() => workflowApi.remove(org(), space(), id)),
    /** @param {string} id */
    makeDefault: (id) => act(() => workflowApi.makeDefault(org(), id)),
    /** @param {WorkflowScheme} scheme */
    setScheme: (scheme) => act(() => workflowApi.setScheme(org(), /** @type {string} */ (space()), scheme)),
  };
}
