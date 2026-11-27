// An organization's work item templates, and what a space adds to them.
import { del, get, orgPath, patch, post, put } from '@/infrastructure/http/client';
import type { ConfigKind, IssueConfig, Layout, LayoutItem, LinkType } from '@/domain/issues/types';

const paths: Record<ConfigKind, string> = {
  types: 'issue-types',
  statuses: 'statuses',
  priorities: 'priorities',
};
/** `space` is empty for the organization's own settings. */
const query = (space: string | undefined) => (space ? `?space=${space}` : '');

export const configApi = {
  issueConfig: (org: string, space: string) =>
    get<IssueConfig>(`${orgPath(org)}/issue-config?space=${space}`),
  layout: (org: string, space: string) =>
    get<Layout>(`${orgPath(org)}/field-layout${query(space)}`),
  saveLayout: (org: string, space: string | undefined, items: LayoutItem[]) =>
    put(`${orgPath(org)}/field-layout${query(space)}`, { items }),
  resetLayout: (org: string, space: string | undefined) =>
    del(`${orgPath(org)}/field-layout${query(space)}`),
  createField: (org: string, body: object) => post(`${orgPath(org)}/fields`, body),
  updateField: (org: string, id: string, body: object) =>
    patch(`${orgPath(org)}/fields/${id}`, body),
  removeField: (org: string, space: string | undefined, id: string) =>
    del(`${orgPath(org)}/fields/${id}${query(space)}`),
  create: (org: string, kind: ConfigKind, body: object) =>
    post(`${orgPath(org)}/${paths[kind]}`, body),
  update: (org: string, kind: ConfigKind, id: string, body: object) =>
    patch(`${orgPath(org)}/${paths[kind]}/${id}`, body),
  remove: (org: string, space: string | undefined, kind: ConfigKind, id: string) =>
    del(`${orgPath(org)}/${paths[kind]}/${id}${query(space)}`),
  linkTypes: (org: string) =>
    get<{ link_types: LinkType[] }>(`${orgPath(org)}/link-types`).then((r) => r.link_types),
};
