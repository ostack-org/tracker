// Changes to work items made from outside the item's own screen.
import type { NewIssue } from '@/domain/issues/types';
import { issueApi } from '@/infrastructure/api/issues/issueApi';

export const createIssue = (org: string, space: string, issue: NewIssue) =>
  issueApi.create(org, space, issue);
export const deleteIssue = (org: string, key: string) => issueApi.remove(org, key);
export const updateIssue = (org: string, key: string, changes: object) =>
  issueApi.update(org, key, changes);
