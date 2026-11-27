// Labels, tones and icons for projects and initiatives.
import { Box, Compass, Flag, Globe, Heart, Layers, Rocket, Shield, Sparkles, Star, Target, Zap } from 'lucide-vue-next'
import type { Health, InitiativeStatus, Progress, ProjectStatus } from '@/api/types'

export const icons = { box: Box, rocket: Rocket, target: Target, flag: Flag, zap: Zap, layers: Layers, compass: Compass, star: Star, heart: Heart, globe: Globe, shield: Shield, sparkles: Sparkles } as const
export const colors = ['#3b7be0', '#8b5cf6', '#2f9e64', '#d9701c', '#d0343f', '#0b8bb5', '#b88400', '#0f8a7c', '#c43f95', '#8b8e95']

export const projectStatuses: { k: ProjectStatus; label: string }[] = [
  { k: 'backlog', label: 'Backlog' }, { k: 'planned', label: 'Planned' }, { k: 'in_progress', label: 'In progress' },
  { k: 'paused', label: 'Paused' }, { k: 'completed', label: 'Completed' }, { k: 'canceled', label: 'Canceled' },
]
export const initiativeStatuses: { k: InitiativeStatus; label: string }[] = [
  { k: 'planned', label: 'Planned' }, { k: 'active', label: 'Active' }, { k: 'completed', label: 'Completed' },
]
export const statusLabel = (s: string) => [...projectStatuses, ...initiativeStatuses].find((x) => x.k === s)?.label ?? s

export const healths: { k: Health; label: string; color: string }[] = [
  { k: 'on_track', label: 'On track', color: 'var(--c-green)' },
  { k: 'at_risk', label: 'At risk', color: 'var(--c-yellow)' },
  { k: 'off_track', label: 'Off track', color: 'var(--c-red)' },
]
export const health = (h: Health | null | undefined) => healths.find((x) => x.k === h)

export const priorities = [
  { v: 0, label: 'No priority' }, { v: 1, label: 'Urgent' }, { v: 2, label: 'High' }, { v: 3, label: 'Medium' }, { v: 4, label: 'Low' },
]
/** The PriorityIcon name for a project priority. */
export const priorityName = (v: number) => (v === 0 ? null : ['', 'Urgent', 'High', 'Medium', 'Low'][v] ?? null)

export const percent = (p: Progress) => (p.total ? Math.round((p.done / p.total) * 100) : 0)

/** The status colour family, as for work item statuses: todo, prog or done. */
export const statusTone = (s: string) =>
  ['in_progress', 'paused', 'active'].includes(s) ? 'prog' : s === 'completed' ? 'done' : 'todo'
