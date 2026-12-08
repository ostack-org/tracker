// @ts-check
import { DAY_MS } from '@/shared/lib/format.js';

/** How long a new sprint lasts unless someone picks other dates. */
export const DEFAULT_SPRINT_WEEKS = 2;

/** @param {import('./types.js').Sprint | undefined} sprint @param {number} now */
export function timeRemaining(sprint, now) {
  if (!sprint?.end_at) return '';
  const d = Math.ceil((new Date(sprint.end_at).getTime() - now) / DAY_MS);
  return d < 0 ? `${-d} days over` : d === 0 ? 'Ends today' : `${d} day${d === 1 ? '' : 's'} remaining`;
}

/** A local calendar day as a date input holds it, "2026-12-07". @param {Date} d */
export function toDay(d) {
  const p = (/** @type {number} */ n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** @param {string} day @param {number} days */
const addDays = (day, days) => {
  const d = new Date(`${day}T00:00`);
  d.setDate(d.getDate() + days);
  return toDay(d);
};

/**
 * The days a sprint runs: its own, or a default length from where the last
 * planned sprint ends (or today, if that is later).
 * @param {import('./types.js').Sprint | null} sprint
 * @param {import('./types.js').Sprint[]} planned the board's open sprints
 * @param {Date} now
 * @returns {{ start: string, end: string }}
 */
export function sprintDays(sprint, planned, now) {
  const today = toDay(now);
  const weeks = DEFAULT_SPRINT_WEEKS * 7;
  if (sprint?.start_at) {
    const start = toDay(new Date(sprint.start_at));
    return { start, end: sprint.end_at ? toDay(new Date(sprint.end_at)) : addDays(start, weeks) };
  }
  const lastEnd = planned
    .map((s) => s.end_at && toDay(new Date(s.end_at)))
    .filter((d) => !!d)
    .sort()
    .pop();
  const start = lastEnd && lastEnd > today ? lastEnd : today;
  return { start, end: addDays(start, weeks) };
}

/**
 * The period to store for the days picked: each day starts at local midnight,
 * so the sprint ends as its end day begins.
 * @param {string} start @param {string} end
 * @returns {{ start_at: string, end_at: string }}
 */
export function sprintPeriod(start, end) {
  if (!start || !end) throw new Error('Pick a start and an end date');
  if (end <= start) throw new Error('The end date must be after the start date');
  return {
    start_at: new Date(`${start}T00:00`).toISOString(),
    end_at: new Date(`${end}T00:00`).toISOString(),
  };
}

/**
 * A space's boards with a sprint running, the ones whose active sprint and
 * backlog are worth a shortcut.
 * @param {import('./types.js').BoardSummary[]} boards
 * @param {string} space
 */
export const runningSprintBoards = (boards, space) => boards.filter((b) => b.space === space && b.active_sprint);
