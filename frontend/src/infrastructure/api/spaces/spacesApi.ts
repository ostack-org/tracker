import { del, get, orgPath, patch, post } from '@/infrastructure/http/client';
import type {
  Group,
  NewSpace,
  Space,
  SpaceChanges,
  SpaceMember,
  SpaceRole,
} from '@/domain/spaces/types';

const spacePath = (org: string, key: string) => `${orgPath(org)}/spaces/${key}`;

export const spacesApi = {
  list: (org: string) => get<{ spaces: Space[] }>(`${orgPath(org)}/spaces`).then((r) => r.spaces),
  get: (org: string, key: string) => get<Space>(spacePath(org, key)),
  create: (org: string, space: NewSpace) => post<Space>(`${orgPath(org)}/spaces`, space),
  update: (org: string, key: string, changes: SpaceChanges) =>
    patch<Space>(spacePath(org, key), changes),
  join: (org: string, key: string) => post<Space>(`${spacePath(org, key)}/join`),
  leave: (org: string, key: string) => post<Space>(`${spacePath(org, key)}/leave`),
  setArchived: (org: string, key: string, archived: boolean) =>
    post(`${spacePath(org, key)}/${archived ? 'archive' : 'restore'}`),

  members: (org: string, key: string) =>
    get<{ members: SpaceMember[] }>(`${spacePath(org, key)}/members`).then((r) => r.members),
  addMember: (
    org: string,
    key: string,
    member: { role: SpaceRole; user_id?: string; group_id?: string },
  ) => post<{ id: string }>(`${spacePath(org, key)}/members`, member),
  setMemberRole: (org: string, key: string, id: string, role: SpaceRole) =>
    patch(`${spacePath(org, key)}/members/${id}`, { role }),
  removeMember: (org: string, key: string, id: string) =>
    del(`${spacePath(org, key)}/members/${id}`),

  groups: (org: string) => get<{ groups: Group[] }>(`${orgPath(org)}/groups`).then((r) => r.groups),
};
