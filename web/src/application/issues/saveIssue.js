// @ts-check
// Saving a work item's fields. The saves of one item run one after another, each
// with the version the previous one returned, wherever they come from and whether
// or not the item is still open.
import { getQueryData, setQueryData } from '@ostack/core/query/index.js';
import { issueApi } from '@/infrastructure/api/issues/issueApi.js';

/** @type {Map<string, Promise<unknown>>} */
const queues = new Map();

/**
 * @param {string} org
 * @param {string} key
 * @param {object} changes
 * @returns {Promise<import('@/domain/issues/types.js').Issue>}
 */
export function saveIssue(org, key, changes) {
  const id = `${org}/${key}`;
  const queryKey = ['issue', org, key];
  const next = (queues.get(id) ?? Promise.resolve()).then(async () => {
    // The version of this item as last seen, never that of whichever is on screen.
    const saved = await issueApi.update(org, key, {
      version: /** @type {import('@/domain/issues/types.js').Issue | undefined} */ (getQueryData(queryKey))?.version,
      ...changes,
    });
    // setQueryData drops a read that started before the save, so it can't put the old item back.
    setQueryData(queryKey, saved);
    return saved;
  });
  queues.set(
    id,
    next.catch(() => {}),
  );
  return next;
}
