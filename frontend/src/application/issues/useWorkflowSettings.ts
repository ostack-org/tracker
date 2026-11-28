// Defining workflows, and in a space picking the one each work type follows.
import { useQuery } from '@tanstack/vue-query';
import { computed } from 'vue';
import {
  workflowPayload,
  type WorkflowDraft,
  type WorkflowScheme,
} from '@/domain/issues/workflows';
import type { Category } from '@/domain/issues/types';
import { configApi } from '@/infrastructure/api/issues/configApi';
import { workflowApi } from '@/infrastructure/api/issues/workflowApi';
import type { WorkSettings } from './useWorkSettings';

export type WorkflowSettings = ReturnType<typeof useWorkflowSettings>;

export function useWorkflowSettings(settings: WorkSettings) {
  const { org, space, act } = settings;
  const list = useQuery({
    queryKey: computed(() => ['workflows', org(), space() ?? '']),
    queryFn: () => workflowApi.list(org(), space() ?? ''),
  });
  /** Workflows this scope can change: in a space only its own. */
  const editable = (w: { space: string | null }) =>
    settings.canWrite.value && (space() ? w.space === space() : w.space === null);

  return {
    list,
    editable,
    save(d: WorkflowDraft) {
      const body = workflowPayload(d, space());
      return act(() =>
        d.id ? workflowApi.save(org(), d.id, body) : workflowApi.create(org(), body),
      );
    },
    /** Adds a status to the scope's statuses and returns its id, or null when refused. */
    async createStatus(name: string, category: Category) {
      let id: string | null = null;
      await act(async () => {
        const made = await configApi.create(org(), 'statuses', { space: space(), name, category });
        id = (made as { id: string }).id;
      });
      return id as string | null;
    },
    remove: (id: string) => act(() => workflowApi.remove(org(), space(), id)),
    makeDefault: (id: string) => act(() => workflowApi.makeDefault(org(), id)),
    setScheme: (scheme: WorkflowScheme) =>
      act(() => workflowApi.setScheme(org(), space()!, scheme)),
  };
}
