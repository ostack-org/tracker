// The form that creates a project or an initiative.
import { useQueryClient } from '@tanstack/vue-query';
import { computed, ref } from 'vue';
import { useMembers, useSession } from '@/application/identity';
import { errorMessage } from '@/shared/domain/errors';
import { swatches } from '@/shared/lib/colors';
import { projectApi } from '@/infrastructure/api/projects/projectApi';
import { useInitiatives } from './queries';

export function useCreatePlan(
  org: () => string,
  kind: 'project' | 'initiative',
  initiative: string | undefined,
  created: (path: string) => void,
) {
  const qc = useQueryClient();
  const session = useSession();
  const members = useMembers(org);
  const initiatives = useInitiatives(org);
  const isProject = computed(() => kind === 'project');
  const form = ref({
    name: '',
    summary: '',
    icon: isProject.value ? 'box' : 'target',
    color: isProject.value ? swatches[0]! : swatches[1]!,
    status: 'planned',
    priority: 0,
    person: session.me?.user.id ?? '',
    start_date: '',
    target_date: '',
    initiative: initiative ?? '',
  });
  const error = ref(''),
    busy = ref(false);
  const invalidate = (...keys: string[]) =>
    Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: [k, org()] })));
  async function submit() {
    error.value = '';
    busy.value = true;
    const v = form.value;
    const common = {
      name: v.name,
      summary: v.summary || null,
      icon: v.icon,
      color: v.color,
      status: v.status,
      target_date: v.target_date || null,
    };
    try {
      if (isProject.value) {
        const p = await projectApi.createProject(org(), {
          ...common,
          priority: v.priority,
          lead_id: v.person || null,
          start_date: v.start_date || null,
          initiatives: v.initiative ? [v.initiative] : [],
        });
        await invalidate('projects', 'initiative', 'initiatives');
        created(`/${org()}/projects/${p.id}`);
      } else {
        const n = await projectApi.createInitiative(org(), {
          ...common,
          owner_id: v.person || null,
        });
        await invalidate('initiatives');
        created(`/${org()}/initiatives/${n.id}`);
      }
    } catch (e) {
      error.value = errorMessage(e, 'Could not create it.');
    } finally {
      busy.value = false;
    }
  }
  return { isProject, form, members, initiatives, error, busy, submit };
}
