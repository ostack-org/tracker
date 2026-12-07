// @ts-check
// Changing a project bar's dates, shown at once while the save is in flight.
import { signal } from '@ostack/core/reactive/index.js';
import { invalidate } from '@ostack/core/query/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { formatDay } from '@/domain/projects/calendar.js';
import { projectApi } from '@/infrastructure/api/projects/projectApi.js';

/** @param {() => string} org */
export function useTimelineDates(org) {
  const pending = signal(/** @type {Record<string, import('@/domain/projects/timelineRows.js').Dates>} */ ({}));
  const error = signal('');
  /** @param {string} id @param {import('@/domain/projects/timelineRows.js').Dates} dates */
  const preview = (id, dates) => pending.update((p) => ({ ...p, [id]: dates }));
  /** @param {string} id */
  const discard = (id) =>
    pending.update((p) => {
      const { [id]: _gone, ...rest } = p;
      return rest;
    });
  /** @param {import('@/domain/projects/timelineRows.js').Row} row @param {number} start @param {number} end */
  async function save(row, start, end) {
    preview(row.id, { start, end });
    error.set('');
    try {
      await projectApi.update(org(), 'projects', row.project.id, { start_date: formatDay(start), target_date: formatDay(end) });
      await Promise.all([invalidate(['projects', org()]), invalidate(['project', org()]), invalidate(['initiative', org()])]);
    } catch (e) {
      error.set(errorMessage(e, 'Could not change the dates.'));
    } finally {
      discard(row.id);
    }
  }
  return { pending, error, preview, discard, save };
}
