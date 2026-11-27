// Changing a bar's dates, shown at once while the save is in flight.
import { useQueryClient } from '@tanstack/vue-query';
import { ref } from 'vue';
import { updateIssue } from '@/application/issues';
import { errorMessage } from '@/shared/domain/errors';
import { formatDay } from '@/domain/projects/calendar';
import type { Dates, Row } from '@/domain/projects/timelineRows';
import { projectApi } from '@/infrastructure/api/projects/projectApi';

export function useTimelineDates(org: () => string) {
  const qc = useQueryClient();
  const pending = ref<Record<string, Dates>>({});
  const error = ref('');
  const preview = (id: string, dates: Dates) => {
    pending.value[id] = dates;
  };
  const discard = (id: string) => {
    delete pending.value[id];
  };
  const invalidate = (...keys: string[][]) =>
    Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));
  async function save(row: Row, start: number, end: number) {
    preview(row.id, { start, end });
    error.value = '';
    try {
      if (row.kind === 'project') {
        await projectApi.update(org(), 'projects', row.project.id, {
          start_date: formatDay(start),
          target_date: formatDay(end),
        });
        await invalidate(['projects', org()], ['project', org()], ['initiative', org()]);
      } else {
        await updateIssue(org(), row.item!.key, {
          start_date: formatDay(start),
          due_date: formatDay(end),
        });
        await invalidate(['project-items', org(), row.project.id], ['issue', org(), row.item!.key]);
      }
    } catch (e) {
      error.value = errorMessage(e, 'Could not change the dates.');
    } finally {
      discard(row.id);
    }
  }
  return { pending, error, preview, discard, save };
}
