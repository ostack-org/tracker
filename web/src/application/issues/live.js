// @ts-check
// Live updates: the server announces each change to an issue, its comments or
// the agent working on it, and the open views refetch what changed.
import { onCleanup, read, watch } from '@ostack/core/reactive/index.js';
import { invalidate } from '@ostack/core/query/index.js';
import { openEventStream } from '@/infrastructure/http/eventStream.js';
import { orgPath } from '@/infrastructure/http/client.js';
import { createEvent } from '@/shared/lib/event.js';
import { announceWorkItemChange, invalidateIssue } from './events.js';

/** @typedef {{ org: string, key: string, kind: 'issue' | 'comment' | 'agent' }} IssueChange */

/** Something on an issue changed, here or anywhere else. @type {ReturnType<typeof createEvent<IssueChange>>} */
export const issueChangedLive = createEvent();

/**
 * Listens to the organization's changes while the calling component lives.
 * @param {import('@ostack/core/reactive/signals.js').MaybeGetter<string>} org
 */
export function useLiveUpdates(org) {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let listsTimer;
  // Many changes arrive together (a move touches several rows): refresh lists once.
  const refreshLists = () => {
    clearTimeout(listsTimer);
    listsTimer = setTimeout(announceWorkItemChange, 400);
  };

  watch(
    () => read(org),
    (o) => {
      let opened = false;
      const close = openEventStream(
        `${orgPath(o)}/live`,
        ({ event, data }) => {
          if (event !== 'change') return;
          /** @type {{ key: string, kind: IssueChange['kind'] }} */
          const c = JSON.parse(data);
          if (c.kind === 'agent') invalidate(['history', o, c.key]);
          else invalidateIssue(o, c.key);
          if (c.kind === 'issue') refreshLists();
          issueChangedLive.publish({ org: o, key: c.key, kind: c.kind });
        },
        // After a gap, whatever changed meanwhile is unknown: refresh what is shown.
        () => {
          if (opened) invalidate([]);
          opened = true;
        },
      );
      onCleanup(() => {
        close();
        clearTimeout(listsTimer);
      });
    },
    { immediate: true },
  );
}
