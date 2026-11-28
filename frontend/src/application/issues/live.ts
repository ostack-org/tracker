// Live updates: the server announces each change to an issue, its comments or
// the agent working on it, and the open views refetch what changed.
import { useQueryClient, type QueryClient } from '@tanstack/vue-query';
import { onScopeDispose, toValue, watch, type MaybeRefOrGetter } from 'vue';
import { openEventStream } from '@/infrastructure/http/eventStream';
import { orgPath } from '@/infrastructure/http/client';
import { createEvent } from '@/shared/lib/event';
import { announceWorkItemChange, invalidateIssue } from './events';

export interface IssueChange {
  qc: QueryClient;
  org: string;
  key: string;
  kind: 'issue' | 'comment' | 'agent';
}

/** Something on an issue changed, here or anywhere else. */
export const issueChangedLive = createEvent<IssueChange>();

/** Listens to the organization's changes while the calling component lives. */
export function useLiveUpdates(org: MaybeRefOrGetter<string>) {
  const qc = useQueryClient();
  let listsTimer: ReturnType<typeof setTimeout> | undefined;
  // Many changes arrive together (a move touches several rows): refresh lists once.
  const refreshLists = () => {
    clearTimeout(listsTimer);
    listsTimer = setTimeout(() => announceWorkItemChange(qc), 400);
  };

  let close: (() => void) | undefined;
  watch(
    () => toValue(org),
    (o) => {
      close?.();
      let opened = false;
      close = openEventStream(
        `${orgPath(o)}/live`,
        ({ event, data }) => {
          if (event !== 'change') return;
          const c = JSON.parse(data) as { key: string; kind: IssueChange['kind'] };
          if (c.kind === 'agent') qc.invalidateQueries({ queryKey: ['history', o, c.key] });
          else invalidateIssue(qc, o, c.key);
          if (c.kind === 'issue') refreshLists();
          issueChangedLive.publish({ qc, org: o, key: c.key, kind: c.kind });
        },
        // After a gap, whatever changed meanwhile is unknown: refresh what is shown.
        () => {
          if (opened) qc.invalidateQueries();
          opened = true;
        },
      );
    },
    { immediate: true },
  );
  onScopeDispose(() => {
    close?.();
    clearTimeout(listsTimer);
  });
}
