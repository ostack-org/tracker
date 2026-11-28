// Workflows and the scheme that picks one per work type in a space.
import { del, get, orgPath, post, put } from '@/infrastructure/http/client';
import type { WorkflowList, WorkflowScheme } from '@/domain/issues/workflows';

const query = (space: string | undefined) => (space ? `?space=${space}` : '');

export const workflowApi = {
  list: (org: string, space: string) =>
    get<WorkflowList>(`${orgPath(org)}/workflows${query(space)}`),
  create: (org: string, body: object) => post(`${orgPath(org)}/workflows`, body),
  save: (org: string, id: string, body: object) => put(`${orgPath(org)}/workflows/${id}`, body),
  remove: (org: string, space: string | undefined, id: string) =>
    del(`${orgPath(org)}/workflows/${id}${query(space)}`),
  makeDefault: (org: string, id: string) => post(`${orgPath(org)}/workflows/${id}/default`, {}),
  setScheme: (org: string, space: string, scheme: WorkflowScheme) =>
    put(`${orgPath(org)}/spaces/${space}/workflow-scheme`, scheme),
};
