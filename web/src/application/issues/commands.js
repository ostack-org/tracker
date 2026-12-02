// @ts-check
// Changes to work items made from outside the item's own screen.
import { issueApi } from '@/infrastructure/api/issues/issueApi.js';

/** @param {string} org @param {string} space @param {import('@/domain/issues/types.js').NewIssue} issue */
export const createIssue = (org, space, issue) => issueApi.create(org, space, issue);
/** @param {string} org @param {string} key */
export const deleteIssue = (org, key) => issueApi.remove(org, key);
/** @param {string} org @param {string} key @param {object} changes */
export const updateIssue = (org, key, changes) => issueApi.update(org, key, changes);
