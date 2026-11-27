import { del, get, orgPath, patch, post, put } from '@/infrastructure/http/client';
import type { Doc, DocGroup, DocTree } from '@/domain/documents/types';

const space = (org: string, key: string) => `${orgPath(org)}/spaces/${key}`;
const doc = (org: string, key: string, id: string) => `${space(org, key)}/documents/${id}`;
const group = (org: string, key: string, id: string) => `${space(org, key)}/document-groups/${id}`;

export const documentApi = {
  tree: (org: string, key: string) => get<DocTree>(`${space(org, key)}/documents`),
  get: (org: string, key: string, id: string) => get<Doc>(doc(org, key, id)),
  create: (org: string, key: string, groupId: string | null) =>
    post<Doc>(`${space(org, key)}/documents`, { title: '', group_id: groupId }),
  update: (org: string, key: string, id: string, changes: object) =>
    patch<Doc>(doc(org, key, id), changes),
  remove: (org: string, key: string, id: string) => del(doc(org, key, id)),
  createGroup: (org: string, key: string, name: string) =>
    post<DocGroup>(`${space(org, key)}/document-groups`, { name }),
  updateGroup: (
    org: string,
    key: string,
    id: string,
    changes: { name?: string; position?: number },
  ) => patch(group(org, key, id), changes),
  removeGroup: (org: string, key: string, id: string) => del(group(org, key, id)),
  setTab: (org: string, key: string, enabled: boolean) =>
    put(`${space(org, key)}/documents-tab`, { enabled }),
};
