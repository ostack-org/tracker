// @ts-check
import { DAY_MS } from '@/shared/lib/format.js';

/** @param {import('./types.js').Sprint | undefined} sprint @param {number} now */
export function timeRemaining(sprint, now) {
  if (!sprint?.end_at) return '';
  const d = Math.ceil((new Date(sprint.end_at).getTime() - now) / DAY_MS);
  return d < 0 ? `${-d} days over` : d === 0 ? 'Ends today' : `${d} day${d === 1 ? '' : 's'} remaining`;
}
/** @param {Date} start @param {number} weeks */
export function sprintPeriod(start, weeks) {
  return {
    start_at: start.toISOString(),
    end_at: new Date(start.getTime() + weeks * 7 * DAY_MS).toISOString(),
  };
}
