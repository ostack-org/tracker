import { get, orgPath, post } from '@/infrastructure/http/client';
import type { NewSpace, Space } from '@/domain/spaces/types';

export const spacesApi = {
  list: (org: string) => get<{ spaces: Space[] }>(`${orgPath(org)}/spaces`).then((r) => r.spaces),
  get: (org: string, key: string) => get<Space>(`${orgPath(org)}/spaces/${key}`),
  create: (org: string, space: NewSpace) => post<Space>(`${orgPath(org)}/spaces`, space),
};
