import { DAY_MS } from '@/shared/lib/format';
import type { Sprint } from './types';

export function timeRemaining(sprint: Sprint | undefined, now: number): string {
  if (!sprint?.end_at) return '';
  const d = Math.ceil((new Date(sprint.end_at).getTime() - now) / DAY_MS);
  return d < 0
    ? `${-d} days over`
    : d === 0
      ? 'Ends today'
      : `${d} day${d === 1 ? '' : 's'} remaining`;
}
export function sprintPeriod(start: Date, weeks: number) {
  return {
    start_at: start.toISOString(),
    end_at: new Date(start.getTime() + weeks * 7 * DAY_MS).toISOString(),
  };
}
