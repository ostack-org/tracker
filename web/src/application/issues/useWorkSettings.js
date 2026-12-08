// @ts-check
// Organization settings hold the templates every space starts from; space
// settings add their own fields, types, statuses and priorities on top, and
// may reorder or hide fields without touching the template.
import { computed, signal } from '@ostack/core/reactive/index.js';
import { useOrgRole } from '@/application/identity/index.js';
import { useSpace } from '@/application/spaces/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { atLeast } from '@/shared/domain/permission.js';
import { fieldPayload, storyPointTypes } from '@/domain/issues/fieldDraft.js';
import { defaultScale } from '@/domain/issues/scales.js';
import { configApi } from '@/infrastructure/api/issues/configApi.js';
import { announceWorkConfigChange } from './events.js';
import { useIssueConfig, useLayout } from './queries.js';

/**
 * @typedef {import('@/domain/issues/fieldDraft.js').FieldDraft} FieldDraft
 * @typedef {import('@/domain/issues/types.js').ConfigKind} ConfigKind
 * @typedef {import('@/domain/issues/types.js').LayoutItem} LayoutItem
 * @typedef {ReturnType<typeof useWorkSettings>} WorkSettings
 */

/**
 * @param {() => string} org
 * @param {() => string | undefined} space
 */
export function useWorkSettings(org, space) {
  const scope = computed(() => space() ?? '');
  const spaceInfo = useSpace(org, scope);
  const config = useIssueConfig(org, scope);
  const layout = useLayout(org, scope);
  const { isAdmin } = useOrgRole(org);
  const canWrite = computed(() => (space() ? atLeast(spaceInfo.data()?.permission, 'admin') : isAdmin()));
  /** The work item types a field here may apply to. */
  const types = computed(() => config.data()?.issue_types ?? []);
  /** In a space, template rows are shown but only its own rows change. @param {{ space_specific: boolean }} row */
  const mine = (row) => canWrite() && (!space() || row.space_specific);

  const error = signal('');
  /**
   * Runs a change and reports whether it worked.
   * @param {() => Promise<unknown>} change
   */
  async function act(change) {
    error.set('');
    try {
      await change();
      await announceWorkConfigChange();
      return true;
    } catch (e) {
      error.set(errorMessage(e, 'Something went wrong.'));
      return false;
    }
  }

  return {
    org,
    space,
    config,
    types,
    layout,
    canWrite,
    mine,
    error,
    act,
    /** @param {LayoutItem[]} items */
    saveLayout: (items) => act(() => configApi.saveLayout(org(), space(), items)),
    resetLayout: () => act(() => configApi.resetLayout(org(), space())),
    /** @param {FieldDraft} draft */
    saveField(draft) {
      const body = { space: space(), ...fieldPayload(draft, types.peek()) };
      return act(() =>
        draft.id
          ? configApi.updateField(org(), draft.id, body)
          : configApi.createField(org(), { ...body, type: draft.type }),
      );
    },
    /** @param {string} id */
    removeField: (id) => act(() => configApi.removeField(org(), space(), id)),
    addStoryPoints: () =>
      act(() =>
        configApi.createField(org(), {
          space: space(),
          name: 'Story points',
          type: 'number',
          description: 'Relative size of the work',
          options: defaultScale.steps,
          issue_types: storyPointTypes(types.peek()),
        }),
      ),
    /** @param {ConfigKind} kind @param {object} body */
    createRow: (kind, body) => act(() => configApi.create(org(), kind, { space: space(), ...body })),
    /** @param {ConfigKind} kind @param {string} id @param {object} body */
    updateRow: (kind, id, body) => act(() => configApi.update(org(), kind, id, { space: space(), ...body })),
    /** @param {ConfigKind} kind @param {string} id */
    removeRow: (kind, id) => act(() => configApi.remove(org(), space(), kind, id)),
  };
}
