// Statuses, health, priorities and progress of projects and initiatives.
import type { Health, InitiativeStatus, Progress, Project, ProjectStatus } from './types';

export const iconNames = [
  'box',
  'rocket',
  'target',
  'flag',
  'zap',
  'layers',
  'compass',
  'star',
  'heart',
  'globe',
  'shield',
  'sparkles',
] as const;
export type IconName = (typeof iconNames)[number];

export const projectStatuses: { k: ProjectStatus; label: string }[] = [
  { k: 'backlog', label: 'Backlog' },
  { k: 'planned', label: 'Planned' },
  { k: 'in_progress', label: 'In progress' },
  { k: 'paused', label: 'Paused' },
  { k: 'completed', label: 'Completed' },
  { k: 'canceled', label: 'Canceled' },
];
export const initiativeStatuses: { k: InitiativeStatus; label: string }[] = [
  { k: 'planned', label: 'Planned' },
  { k: 'active', label: 'Active' },
  { k: 'completed', label: 'Completed' },
];
export const statusLabel = (s: string) =>
  [...projectStatuses, ...initiativeStatuses].find((x) => x.k === s)?.label ?? s;
/** The status colour family, as for work item statuses. */
export const statusTone = (s: string) =>
  ['in_progress', 'paused', 'active'].includes(s) ? 'prog' : s === 'completed' ? 'done' : 'todo';
export const isFinished = (s: ProjectStatus) => s === 'completed' || s === 'canceled';

export const healths: {
  k: Health;
  label: string;
  color: string;
  tone: 'done' | 'yellow' | 'danger';
}[] = [
  { k: 'on_track', label: 'On track', color: 'var(--c-green)', tone: 'done' },
  { k: 'at_risk', label: 'At risk', color: 'var(--c-yellow)', tone: 'yellow' },
  { k: 'off_track', label: 'Off track', color: 'var(--c-red)', tone: 'danger' },
];
export const healthOf = (h: Health | null | undefined) => healths.find((x) => x.k === h);

export const priorities = [
  { v: 0, label: 'No priority' },
  { v: 1, label: 'Urgent' },
  { v: 2, label: 'High' },
  { v: 3, label: 'Medium' },
  { v: 4, label: 'Low' },
];
/** The priority icon's name for a project priority. */
export const priorityName = (v: number) =>
  v === 0 ? null : (['', 'Urgent', 'High', 'Medium', 'Low'][v] ?? null);

export const percent = (p: Progress) => (p.total ? Math.round((p.done / p.total) * 100) : 0);
export const share = (n: number, p: Progress) => (p.total ? (n / p.total) * 100 : 0);

/** Adds the id to the list, or takes it out. */
export const toggled = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];

export type ProjectFilter = 'active' | 'completed' | 'all';
export const projectFilterLabels: Record<ProjectFilter, string> = {
  active: 'Open',
  completed: 'Done',
  all: 'All',
};
export const inFilter = (p: Project, f: ProjectFilter) =>
  f === 'all' || (f === 'completed') === isFinished(p.status);
export function searchProjects(projects: Project[], filter: ProjectFilter, query: string) {
  const t = query.trim().toLowerCase();
  return projects
    .filter((p) => inFilter(p, filter))
    .filter((p) => !t || p.name.toLowerCase().includes(t) || p.summary?.toLowerCase().includes(t));
}
