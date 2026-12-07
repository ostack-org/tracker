// @ts-check
// The form that creates a project or an initiative.
import { computed, signal } from '@ostack/core/reactive/index.js';
import { invalidate } from '@ostack/core/query/index.js';
import { useMembers, useSession } from '@/application/identity/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { swatches } from '@ostack/ui/lib/colors.js';
import { projectApi } from '@/infrastructure/api/projects/projectApi.js';
import { useInitiatives } from './queries.js';

/**
 * @param {() => string} org
 * @param {'project' | 'initiative'} kind
 * @param {string | undefined} initiative
 * @param {(path: string) => void} created
 */
export function useCreatePlan(org, kind, initiative, created) {
  const session = useSession();
  const members = useMembers(org);
  const initiatives = useInitiatives(org);
  const isProject = kind === 'project';
  const form = signal({
    name: '',
    summary: '',
    icon: isProject ? 'box' : 'target',
    color: isProject ? swatches[0] : swatches[1],
    status: 'planned',
    priority: 0,
    person: session.me()?.user.id ?? '',
    start_date: '',
    target_date: '',
    initiative: initiative ?? '',
  });
  /** Changes some fields of the form. @param {Partial<ReturnType<typeof form.peek>>} changes */
  const set = (changes) => form.set({ ...form.peek(), ...changes });
  const error = signal('');
  const busy = signal(false);
  /** @param {...string} keys */
  const refresh = (...keys) => Promise.all(keys.map((k) => invalidate([k, org()])));
  async function submit() {
    error.set('');
    busy.set(true);
    const v = form.peek();
    const common = {
      name: v.name,
      summary: v.summary || null,
      icon: v.icon,
      color: v.color,
      status: v.status,
      target_date: v.target_date || null,
    };
    try {
      if (isProject) {
        const p = await projectApi.createProject(org(), {
          ...common,
          priority: v.priority,
          lead_id: v.person || null,
          start_date: v.start_date || null,
          initiatives: v.initiative ? [v.initiative] : [],
        });
        await refresh('projects', 'initiative', 'initiatives');
        created(`/${org()}/projects/${p.id}`);
      } else {
        const n = await projectApi.createInitiative(org(), { ...common, owner_id: v.person || null });
        await refresh('initiatives');
        created(`/${org()}/initiatives/${n.id}`);
      }
    } catch (e) {
      error.set(errorMessage(e, 'Could not create it.'));
    } finally {
      busy.set(false);
    }
  }
  return { isProject, form, set, members, initiatives, error, busy, submit };
}
