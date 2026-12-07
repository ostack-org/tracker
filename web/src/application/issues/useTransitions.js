// @ts-check
// Moving an item through its workflow. The choices load when first asked for;
// a transition that needs a comment waits for one in `asking`.
import { signal } from '@ostack/core/reactive/index.js';
import { invalidate, mutation, query } from '@ostack/core/query/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { issueApi } from '@/infrastructure/api/issues/issueApi.js';
import { announceWorkItemChange, invalidateIssue } from './events.js';

/** @typedef {import('@/domain/issues/types.js').Transition} Transition */

/**
 * @param {{ org: () => string, key: () => string, version: () => number | undefined }} item
 * @param {{ error: (message: string) => void, changed: () => void }} on
 */
export function useTransitions(item, on) {
  const opened = signal(false);
  const transitions = query({
    key: () => ['transitions', item.org(), item.key()],
    fn: () => issueApi.transitions(item.org(), item.key()),
    enabled: opened,
  });
  const move = mutation({
    /** @param {{ transition: Transition, comment?: string }} v */
    fn: ({ transition, comment }) => issueApi.transition(item.org(), item.key(), transition.id, item.version(), comment),
    onError: (e) => on.error(errorMessage(e)),
    onSuccess: () => on.changed(),
    onSettled: () => {
      invalidateIssue(item.org(), item.key());
      invalidate(['issue']);
      announceWorkItemChange();
    },
  });
  const asking = signal(/** @type {Transition | null} */ (null));
  /** Moves at once, or asks for the comment the transition requires first. @param {Transition} t */
  function take(t) {
    if (t.comment_required) asking.set(t);
    else move.mutate({ transition: t });
  }
  /** @param {string} comment */
  function answer(comment) {
    const t = asking.peek();
    if (t) move.mutate({ transition: t, comment });
    asking.set(null);
  }
  return { transitions, move, asking, take, answer, load: () => opened.set(true) };
}
