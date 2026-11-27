import { del, get, orgPath, patch, post, put } from '@/infrastructure/http/client';
import type {
  Card,
  Comment,
  Criteria,
  HistoryEntry,
  Issue,
  Links,
  NewIssue,
  SearchResult,
  Transition,
} from '@/domain/issues/types';

const item = (org: string, key: string) => `${orgPath(org)}/issues/${key}`;

export const issueApi = {
  get: (org: string, key: string) => get<Issue>(item(org, key)),
  create: (org: string, space: string, issue: NewIssue) =>
    post<Issue>(`${orgPath(org)}/spaces/${space}/issues`, issue),
  update: (org: string, key: string, changes: object) => patch<Issue>(item(org, key), changes),
  remove: (org: string, key: string) => del(item(org, key)),
  transitions: (org: string, key: string) =>
    get<{ transitions: Transition[] }>(`${item(org, key)}/transitions`).then((r) => r.transitions),
  transition: (org: string, key: string, transition: string, version: number | undefined) =>
    post(`${item(org, key)}/transitions`, { transition, version }),
  comments: (org: string, key: string) =>
    get<{ comments: Comment[] }>(`${item(org, key)}/comments`).then((r) => r.comments),
  addComment: (org: string, key: string, body: string) =>
    post(`${item(org, key)}/comments`, { body }),
  removeComment: (org: string, key: string, id: string) => del(`${item(org, key)}/comments/${id}`),
  links: (org: string, key: string) => get<Links>(`${item(org, key)}/links`),
  addLink: (org: string, key: string, type: string, issue: string) =>
    post(`${item(org, key)}/links`, { type, issue }),
  removeLink: (org: string, key: string, id: string) => del(`${item(org, key)}/links/${id}`),
  setVote: (org: string, key: string, on: boolean) =>
    on ? put(`${item(org, key)}/vote`) : del(`${item(org, key)}/vote`),
  setWatching: (org: string, key: string, on: boolean) =>
    on ? put(`${item(org, key)}/watchers`) : del(`${item(org, key)}/watchers`),
  history: (org: string, key: string) =>
    get<{ history: HistoryEntry[] }>(`${item(org, key)}/history`).then((r) => r.history),
  search: (
    org: string,
    body: { criteria: Criteria; order?: 'updated' | 'rank'; limit: number; cursor?: string },
  ) => post<SearchResult>(`${orgPath(org)}/search`, body),
  /** Every issue matching the criteria, up to max, a page at a time. */
  async searchAll(
    org: string,
    criteria: Criteria,
    max = 500,
    order: 'updated' | 'rank' = 'updated',
  ): Promise<Card[]> {
    const out: Card[] = [];
    let cursor: string | null = '';
    while (cursor !== null && out.length < max) {
      const r: SearchResult = await issueApi.search(org, {
        criteria,
        order,
        limit: 100,
        cursor: cursor || undefined,
      });
      out.push(...r.issues);
      cursor = r.next;
    }
    return out;
  },
};
