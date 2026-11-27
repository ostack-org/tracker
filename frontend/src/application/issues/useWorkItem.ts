// One open work item: what is known about it, and the changes made to it.
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import { computed, ref, watch as watchValue } from 'vue';
import { useSession } from '@/application/identity';
import { errorMessage } from '@/shared/domain/errors';
import { atLeast } from '@/shared/domain/permission';
import { issueApi } from '@/infrastructure/api/issues/issueApi';
import { announceWorkItemChange, invalidateIssue } from './events';
import { useIssue, useIssueConfig } from './queries';
import { saveIssue } from './saveIssue';

export type WorkItemContext = ReturnType<typeof useWorkItem>;

export function useWorkItem(org: () => string, key: () => string) {
  const qc = useQueryClient();
  const session = useSession();
  const queries = useIssue(org, key);
  const item = computed(() => queries.issue.data.value);
  const config = useIssueConfig(org, () => item.value?.space ?? '');
  const canEdit = computed(() => atLeast(item.value?.permission, 'edit'));

  const error = ref('');
  watchValue(key, () => {
    error.value = '';
  });
  /** Refreshes an item, by default the open one, and the lists it appears in. */
  function refresh(of?: string) {
    invalidateIssue(qc, org(), of ?? key());
    announceWorkItemChange(qc);
  }
  /** Reports a failure, naming the item if it is no longer the open one. */
  function fail(e: unknown, of?: string) {
    error.value = of && of !== key() ? `Couldn’t save ${of}: ${errorMessage(e)}` : errorMessage(e);
    refresh(of);
  }
  const succeed = () => {
    error.value = '';
    refresh();
  };
  /** A change that reports its failure on the item and refreshes after success. */
  function command<V = void>(fn: (v: V) => Promise<unknown>) {
    return useMutation({ mutationFn: fn, onSuccess: () => succeed(), onError: (e) => fail(e) });
  }

  // Field edits send the version read, so a concurrent change is refused.
  const save = (of: string, changes: object) => saveIssue(qc, org(), of, changes);
  const update = command((changes: Record<string, unknown>) => save(key(), changes));

  const vote = command(() => issueApi.setVote(org(), key(), !item.value?.voted));
  const watch = command(() => issueApi.setWatching(org(), key(), !item.value?.watching));

  return {
    org,
    key,
    session,
    queries,
    item,
    config,
    canEdit,
    error,
    refresh,
    fail,
    succeed,
    command,
    save,
    update,
    vote,
    watch,
  };
}
