// Organization settings hold the templates every space starts from; space
// settings add their own fields, types, statuses and priorities on top, and
// may reorder or hide fields without touching the template.
import { useQueryClient } from '@tanstack/vue-query';
import { computed, ref } from 'vue';
import { useOrgRole } from '@/application/identity';
import { useSpace } from '@/application/spaces';
import { errorMessage } from '@/shared/domain/errors';
import { atLeast } from '@/shared/domain/permission';
import { fieldPayload, type FieldDraft } from '@/domain/issues/fieldDraft';
import { defaultScale } from '@/domain/issues/scales';
import type { ConfigKind, LayoutItem } from '@/domain/issues/types';
import { configApi } from '@/infrastructure/api/issues/configApi';
import { workConfigChanged } from './events';
import { useIssueConfig, useLayout } from './queries';

export type WorkSettings = ReturnType<typeof useWorkSettings>;

export function useWorkSettings(org: () => string, space: () => string | undefined) {
  const qc = useQueryClient();
  const scope = computed(() => space() ?? '');
  const spaceInfo = useSpace(org, scope);
  const config = useIssueConfig(org, scope);
  const layout = useLayout(org, scope);
  const { isAdmin } = useOrgRole(org);
  const canWrite = computed(() =>
    space() ? atLeast(spaceInfo.data.value?.permission, 'admin') : isAdmin.value,
  );
  /** In a space, template rows are shown but only its own rows change. */
  const mine = (row: { space_specific: boolean }) =>
    canWrite.value && (!space() || row.space_specific);

  const error = ref('');
  /** Runs a change and reports whether it worked. */
  async function act(change: () => Promise<unknown>) {
    error.value = '';
    try {
      await change();
      const refreshed = Promise.all(
        ['issue-config', 'layout', 'issue'].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      );
      workConfigChanged.publish(qc);
      await refreshed;
      return true;
    } catch (e) {
      error.value = errorMessage(e, 'Something went wrong.');
      return false;
    }
  }

  return {
    org,
    space,
    config,
    layout,
    canWrite,
    mine,
    error,
    saveLayout: (items: LayoutItem[]) => act(() => configApi.saveLayout(org(), space(), items)),
    resetLayout: () => act(() => configApi.resetLayout(org(), space())),
    saveField(draft: FieldDraft) {
      const body = { space: space(), ...fieldPayload(draft) };
      return act(() =>
        draft.id
          ? configApi.updateField(org(), draft.id, body)
          : configApi.createField(org(), { ...body, type: draft.type }),
      );
    },
    removeField: (id: string) => act(() => configApi.removeField(org(), space(), id)),
    addStoryPoints: () =>
      act(() =>
        configApi.createField(org(), {
          space: space(),
          name: 'Story points',
          type: 'number',
          description: 'Relative size of the work',
          options: defaultScale.steps,
        }),
      ),
    createRow: (kind: ConfigKind, body: object) =>
      act(() => configApi.create(org(), kind, { space: space(), ...body })),
    updateRow: (kind: ConfigKind, id: string, body: object) =>
      act(() => configApi.update(org(), kind, id, { space: space(), ...body })),
    removeRow: (kind: ConfigKind, id: string) =>
      act(() => configApi.remove(org(), space(), kind, id)),
  };
}
