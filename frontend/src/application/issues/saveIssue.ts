// Saving a work item's fields. The saves of one item run one after another, each
// with the version the previous one returned, wherever they come from and whether
// or not the item is still open.
import type { QueryClient } from '@tanstack/vue-query';
import type { Issue } from '@/domain/issues/types';
import { issueApi } from '@/infrastructure/api/issues/issueApi';

const queues = new Map<string, Promise<unknown>>();

export function saveIssue(
  qc: QueryClient,
  org: string,
  key: string,
  changes: object,
): Promise<Issue> {
  const id = `${org}/${key}`,
    queryKey = ['issue', org, key];
  const next = (queues.get(id) ?? Promise.resolve()).then(async () => {
    // The version of this item as last seen, never that of whichever is on screen.
    const saved = await issueApi.update(org, key, {
      version: qc.getQueryData<Issue>(queryKey)?.version,
      ...changes,
    });
    // A read that started before the save must not put the old item back.
    await qc.cancelQueries({ queryKey });
    qc.setQueryData(queryKey, saved);
    return saved;
  });
  queues.set(
    id,
    next.catch(() => {}),
  );
  return next;
}
