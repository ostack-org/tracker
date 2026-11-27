// Projects and initiatives live above spaces.
import type { Status } from '@/domain/issues';
import type { Person } from '@/shared/domain/person';
import type { PlanRef } from '@/shared/domain/reference';

export type ProjectStatus =
  'backlog' | 'planned' | 'in_progress' | 'paused' | 'completed' | 'canceled';
export type InitiativeStatus = 'planned' | 'active' | 'completed';
export type Health = 'on_track' | 'at_risk' | 'off_track';
/** What a plan is, named as its API collection. */
export type PlanKind = 'projects' | 'initiatives';

export interface Progress {
  total: number;
  started: number;
  done: number;
}
export interface Milestone {
  id: string;
  name: string;
  description: string | null;
  target_date: string | null;
  progress: Progress;
}
export interface Update {
  id: string;
  health: Health;
  body: string;
  author: Person | null;
  created_at: string;
  can_delete: boolean;
}
export interface Project {
  id: string;
  name: string;
  summary: string | null;
  description: string | null;
  color: string;
  icon: string;
  status: ProjectStatus;
  priority: number;
  lead: Person | null;
  start_date: string | null;
  target_date: string | null;
  health: Health | null;
  progress: Progress;
  initiatives: PlanRef[];
  milestones: Milestone[];
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  can_delete: boolean;
  members?: Person[];
  spaces?: { key: string; name: string }[];
  latest_update?: Update;
}
export interface ProjectItem {
  id: string;
  key: string;
  space: string;
  title: string;
  type: string;
  hierarchy_level: number;
  status: Status;
  priority: string | null;
  assignee: Person | null;
  parent_id: string | null;
  milestone_id: string | null;
  start_date: string | null;
  due_date: string | null;
}
export interface Initiative {
  id: string;
  name: string;
  summary: string | null;
  description: string | null;
  color: string;
  icon: string;
  status: InitiativeStatus;
  owner: Person | null;
  target_date: string | null;
  health: Health | null;
  project_count: number;
  progress: Progress;
  created_at: string;
  updated_at: string;
  can_delete: boolean;
  projects?: Project[];
  latest_update?: Update;
}
export type { PlanRef };
