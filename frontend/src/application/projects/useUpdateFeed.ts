// Status updates: a health call and a short write-up.
import { useQueryClient } from '@tanstack/vue-query';
import { reactive, ref } from 'vue';
import { errorMessage } from '@/shared/domain/errors';
import type { Health, PlanKind } from '@/domain/projects/types';
import { projectApi } from '@/infrastructure/api/projects/projectApi';
import { useUpdates } from './queries';

export function useUpdateFeed(org: () => string, kind: PlanKind, id: () => string) {
  const qc = useQueryClient();
  const updates = useUpdates(org, kind, id);
  const writing = ref(false),
    health = ref<Health>('on_track'),
    body = ref(''),
    error = ref(''),
    busy = ref(false);
  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['updates', org(), kind, id()] }),
      qc.invalidateQueries({ queryKey: [kind === 'projects' ? 'project' : 'initiative', org()] }),
      qc.invalidateQueries({ queryKey: [kind, org()] }),
    ]);
  async function submit() {
    error.value = '';
    busy.value = true;
    try {
      await projectApi.postUpdate(org(), kind, id(), { health: health.value, body: body.value });
      body.value = '';
      writing.value = false;
      await refresh();
    } catch (e) {
      error.value = errorMessage(e, 'Could not post the update.');
    } finally {
      busy.value = false;
    }
  }
  async function remove(update: string) {
    await projectApi.removeUpdate(org(), update);
    await refresh();
  }
  return reactive({ updates, writing, health, body, error, busy, submit, remove });
}
