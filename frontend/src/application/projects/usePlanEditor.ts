// Editing one project or initiative in place.
import { useQueryClient } from '@tanstack/vue-query';
import { ref, watch, type Ref } from 'vue';
import { errorMessage } from '@/shared/domain/errors';
import type { Initiative, PlanKind, Project } from '@/domain/projects/types';
import { projectApi } from '@/infrastructure/api/projects/projectApi';
import { refreshPlans } from './queries';

export type PlanEditor = ReturnType<typeof usePlanEditor>;

export function usePlanEditor(
  kind: PlanKind,
  org: () => string,
  id: () => string,
  record: Ref<Project | Initiative | undefined>,
) {
  const qc = useQueryClient();
  const recordId = () => record.value?.id ?? id();
  const refresh = () => refreshPlans(qc, org());
  const error = ref('');
  /** Runs a change, then refreshes; reports a failure on the page. */
  async function attempt(
    change: () => Promise<unknown>,
    failure: string | ((e: unknown) => string),
  ) {
    error.value = '';
    try {
      await change();
      return true;
    } catch (e) {
      error.value = typeof failure === 'string' ? errorMessage(e, failure) : failure(e);
      return false;
    }
  }
  const save = (changes: Record<string, unknown>) =>
    attempt(async () => {
      await projectApi.update(org(), kind, recordId(), changes);
      await refresh();
    }, 'Could not save.');

  const name = ref(''),
    summary = ref(''),
    description = ref('');
  watch(
    record,
    (v) => {
      if (v) {
        name.value = v.name;
        summary.value = v.summary ?? '';
        description.value = v.description ?? '';
      }
    },
    { immediate: true },
  );
  const saveName = () => {
    const t = name.value.trim();
    if (!t) name.value = record.value!.name;
    else if (t !== record.value!.name) save({ name: t });
  };
  const saveSummary = () => {
    if (summary.value.trim() !== (record.value!.summary ?? ''))
      save({ summary: summary.value.trim() || null });
  };
  const saveDescription = () => {
    if (description.value !== (record.value!.description ?? ''))
      save({ description: description.value || null });
  };

  async function remove() {
    await projectApi.remove(org(), kind, recordId());
    await refresh();
  }
  return {
    org,
    recordId,
    refresh,
    error,
    attempt,
    save,
    name,
    summary,
    description,
    saveName,
    saveSummary,
    saveDescription,
    remove,
  };
}
