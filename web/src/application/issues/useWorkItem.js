// @ts-check
// One open work item: what is known about it, and the changes made to it.
import { atLeast } from '@/shared/domain/permission.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { computed, signal, watch } from '@ostack/core/reactive/index.js';
import { mutation } from '@ostack/core/query/index.js';
import { useSession } from '@/application/identity/index.js';
import { issueApi } from '@/infrastructure/api/issues/issueApi.js';
import { announceWorkItemChange, invalidateIssue } from './events.js';
import { useIssue, useIssueConfig } from './queries.js';
import { saveIssue } from './saveIssue.js';

/** @typedef {ReturnType<typeof useWorkItem>} WorkItemContext */

/**
 * @param {() => string} org
 * @param {() => string} key
 */
export function useWorkItem(org, key) {
  const session = useSession();
  const queries = useIssue(org, key);
  const item = computed(() => queries.issue.data());
  const config = useIssueConfig(org, () => item()?.space ?? '');
  const canEdit = computed(() => atLeast(item()?.permission, 'edit'));

  const error = signal('');
  watch(key, () => error.set(''));
  /** Refreshes an item, by default the open one, and the lists it appears in. @param {string} [of] */
  function refresh(of) {
    invalidateIssue(org(), of ?? key());
    announceWorkItemChange();
  }
  /** Reports a failure, naming the item if it is no longer the open one. @param {unknown} e @param {string} [of] */
  function fail(e, of) {
    error.set(of && of !== key() ? `Couldn’t save ${of}: ${errorMessage(e)}` : errorMessage(e));
    refresh(of);
  }
  const succeed = () => {
    error.set('');
    refresh();
  };
  /**
   * A change that reports its failure on the item and refreshes after success.
   * @template [V=void]
   * @param {(v: V) => Promise<unknown>} fn
   */
  function command(fn) {
    return mutation({ fn, onSuccess: () => succeed(), onError: (e) => fail(e) });
  }

  // Field edits send the version read, so a concurrent change is refused.
  /** @param {string} of @param {object} changes */
  const save = (of, changes) => saveIssue(org(), of, changes);
  const update = command(/** @param {Record<string, unknown>} changes */ (changes) => save(key(), changes));

  const toggleWatch = command(() => issueApi.setWatching(org(), key(), !item()?.watching));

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
    watch: toggleWatch,
  };
}
