import { del, get, orgPath, patch, post } from '@/infrastructure/http/client';
import type {
  Health,
  Initiative,
  PlanKind,
  Project,
  ProjectItem,
  Update,
} from '@/domain/projects/types';

const project = (org: string, id: string) => `${orgPath(org)}/projects/${id}`;
const plan = (org: string, kind: PlanKind, id: string) => `${orgPath(org)}/${kind}/${id}`;

export const projectApi = {
  list: (org: string, initiative?: string) =>
    get<{ projects: Project[] }>(
      `${orgPath(org)}/projects${initiative ? `?initiative=${encodeURIComponent(initiative)}` : ''}`,
    ).then((r) => r.projects),
  get: (org: string, id: string) => get<Project>(project(org, id)),
  items: (org: string, id: string) =>
    get<{ items: ProjectItem[] }>(`${project(org, id)}/items`).then((r) => r.items),
  initiatives: (org: string) =>
    get<{ initiatives: Initiative[] }>(`${orgPath(org)}/initiatives`).then((r) => r.initiatives),
  initiative: (org: string, id: string) => get<Initiative>(`${orgPath(org)}/initiatives/${id}`),

  createProject: (org: string, body: object) => post<Project>(`${orgPath(org)}/projects`, body),
  createInitiative: (org: string, body: object) =>
    post<Initiative>(`${orgPath(org)}/initiatives`, body),
  update: (org: string, kind: PlanKind, id: string, changes: object) =>
    patch(plan(org, kind, id), changes),
  remove: (org: string, kind: PlanKind, id: string) => del(plan(org, kind, id)),

  createMilestone: (org: string, id: string, body: object) =>
    post(`${project(org, id)}/milestones`, body),
  updateMilestone: (org: string, id: string, milestone: string, body: object) =>
    patch(`${project(org, id)}/milestones/${milestone}`, body),
  removeMilestone: (org: string, id: string, milestone: string) =>
    del(`${project(org, id)}/milestones/${milestone}`),

  updates: (org: string, kind: PlanKind, id: string) =>
    get<{ updates: Update[] }>(`${plan(org, kind, id)}/updates`).then((r) => r.updates),
  postUpdate: (org: string, kind: PlanKind, id: string, update: { health: Health; body: string }) =>
    post(`${plan(org, kind, id)}/updates`, update),
  removeUpdate: (org: string, id: string) => del(`${orgPath(org)}/updates/${id}`),
};
