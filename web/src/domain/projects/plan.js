// @ts-check
// Statuses, health, priorities and progress of projects and initiatives.

/**
 * @typedef {import('./types.js').Health} Health
 * @typedef {import('./types.js').InitiativeStatus} InitiativeStatus
 * @typedef {import('./types.js').Progress} Progress
 * @typedef {import('./types.js').Project} Project
 * @typedef {import('./types.js').ProjectStatus} ProjectStatus
 * @typedef {'active' | 'completed' | 'all'} ProjectFilter
 */

export const iconNames = ['box', 'rocket', 'target', 'flag', 'zap', 'layers', 'compass', 'star', 'heart', 'globe', 'shield', 'sparkles'];

/** @type {{ k: ProjectStatus, label: string }[]} */
export const projectStatuses = [
  { k: 'backlog', label: 'Backlog' },
  { k: 'planned', label: 'Planned' },
  { k: 'in_progress', label: 'In progress' },
  { k: 'paused', label: 'Paused' },
  { k: 'completed', label: 'Completed' },
  { k: 'canceled', label: 'Canceled' },
];
/** @type {{ k: InitiativeStatus, label: string }[]} */
export const initiativeStatuses = [
  { k: 'planned', label: 'Planned' },
  { k: 'active', label: 'Active' },
  { k: 'completed', label: 'Completed' },
];
/** @param {string} s */
export const statusLabel = (s) => [...projectStatuses, ...initiativeStatuses].find((x) => x.k === s)?.label ?? s;
/** The status colour family, as for work item statuses. @param {string} s */
export const statusTone = (s) => (['in_progress', 'paused', 'active'].includes(s) ? 'prog' : s === 'completed' ? 'done' : 'todo');
/** @param {ProjectStatus} s */
export const isFinished = (s) => s === 'completed' || s === 'canceled';

/** @type {{ k: Health, label: string, color: string, tone: 'done' | 'yellow' | 'danger' }[]} */
export const healths = [
  { k: 'on_track', label: 'On track', color: 'var(--c-green)', tone: 'done' },
  { k: 'at_risk', label: 'At risk', color: 'var(--c-yellow)', tone: 'yellow' },
  { k: 'off_track', label: 'Off track', color: 'var(--c-red)', tone: 'danger' },
];
/** @param {Health | null | undefined} h */
export const healthOf = (h) => healths.find((x) => x.k === h);

export const priorities = [
  { v: 0, label: 'No priority' },
  { v: 1, label: 'Urgent' },
  { v: 2, label: 'High' },
  { v: 3, label: 'Medium' },
  { v: 4, label: 'Low' },
];
/** The priority icon's name for a project priority. @param {number} v */
export const priorityName = (v) => (v === 0 ? null : (['', 'Urgent', 'High', 'Medium', 'Low'][v] ?? null));

/** @param {Progress} p */
export const percent = (p) => (p.total ? Math.round((p.done / p.total) * 100) : 0);
/** @param {number} n @param {Progress} p */
export const share = (n, p) => (p.total ? (n / p.total) * 100 : 0);

/** Adds the id to the list, or takes it out. @param {string[]} ids @param {string} id */
export const toggled = (ids, id) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

/** @type {Record<ProjectFilter, string>} */
export const projectFilterLabels = { active: 'Open', completed: 'Done', all: 'All' };
/** @param {Project} p @param {ProjectFilter} f */
export const inFilter = (p, f) => f === 'all' || (f === 'completed') === isFinished(p.status);
/** @param {Project[]} projects @param {ProjectFilter} filter @param {string} query */
export function searchProjects(projects, filter, query) {
  const t = query.trim().toLowerCase();
  return projects
    .filter((p) => inFilter(p, filter))
    .filter((p) => !t || p.name.toLowerCase().includes(t) || p.summary?.toLowerCase().includes(t));
}
