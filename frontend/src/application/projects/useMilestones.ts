import { useQueryClient } from '@tanstack/vue-query';
import { ref } from 'vue';
import type { Milestone } from '@/domain/projects/types';
import { projectApi } from '@/infrastructure/api/projects/projectApi';
import type { PlanEditor } from './usePlanEditor';

export type Milestones = ReturnType<typeof useMilestones>;

export function useMilestones(editor: PlanEditor) {
  const qc = useQueryClient();
  const editing = ref<string | null>(null); // milestone id, or 'new'
  const draft = ref({ name: '', target_date: '' });
  function edit(m?: Milestone) {
    editing.value = m?.id ?? 'new';
    draft.value = { name: m?.name ?? '', target_date: m?.target_date ?? '' };
  }
  const cancel = () => {
    editing.value = null;
  };
  async function save() {
    if (!draft.value.name.trim()) return;
    const body = { name: draft.value.name.trim(), target_date: draft.value.target_date || null };
    await editor.attempt(async () => {
      if (editing.value === 'new')
        await projectApi.createMilestone(editor.org(), editor.recordId(), body);
      else await projectApi.updateMilestone(editor.org(), editor.recordId(), editing.value!, body);
      editing.value = null;
      await editor.refresh();
    }, 'Could not save the milestone.');
  }
  async function remove(id: string) {
    await projectApi.removeMilestone(editor.org(), editor.recordId(), id);
    await Promise.all([
      editor.refresh(),
      qc.invalidateQueries({ queryKey: ['project-items', editor.org()] }),
    ]);
  }
  return { editing, draft, edit, cancel, save, remove };
}
