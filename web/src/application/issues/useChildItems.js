// @ts-check
// Children are added inline: type a summary, Enter creates it and keeps the
// field open for the next one; Esc or leaving it empty closes it. A child may
// be any type one level down: a story by default under an epic.
import { canHaveChildren, childKind } from '@/domain/issues/hierarchy.js';
import { computed, signal, watch } from '@ostack/core/reactive/index.js';
import { mutation } from '@ostack/core/query/index.js';
import { issueApi } from '@/infrastructure/api/issues/issueApi.js';
import { useChildRename } from './useChildRename.js';

/** @param {import('./useWorkItem.js').WorkItemContext} work */
export function useChildItems(work) {
  const children = computed(() => work.item()?.children ?? []);
  const donePct = computed(() => {
    const done = children().filter((c) => c.status_category === 'done').length;
    return children().length ? Math.round((100 * done) / children().length) : 0;
  });
  const kind = computed(() => childKind(work.item(), work.config.data()?.issue_types));
  const allowed = computed(() => {
    const item = work.item();
    return !!item && canHaveChildren(item);
  });

  const adding = signal(false);
  const draft = signal('');
  /** The type picked for new children; empty, or one that no longer fits, means the default. */
  const picked = signal('');
  const type = computed(() => (kind().types.includes(picked()) ? picked() : kind().type));
  /** Bumped each time the field should take the cursor. */
  const focusRequest = signal(0);
  const start = () => {
    adding.set(true);
    focusRequest.update((n) => n + 1);
  };
  const create = mutation({
    /** @param {string} title */
    fn: (title) => {
      const item = /** @type {import('@/domain/issues/types.js').Issue} */ (work.item.peek());
      return issueApi.create(work.org(), item.space, { title, type: type.peek(), parent: item.key });
    },
    onSuccess: work.succeed,
    onError: (e, title) => {
      if (!draft.peek()) draft.set(title);
      work.fail(e);
    },
  });
  function submit() {
    const t = draft.peek().trim();
    if (!t || create.pending.peek()) return;
    draft.set('');
    create.mutate(t);
  }
  const cancel = () => {
    draft.set('');
    adding.set(false);
  };
  const leave = () => {
    if (!draft.peek().trim()) adding.set(false);
  };
  watch(work.key, () => (cancel(), picked.set('')));
  const rename = useChildRename(work);
  return {
    children,
    donePct,
    kind,
    allowed,
    adding,
    draft,
    type,
    /** @param {string} name */
    pick: (name) => picked.set(name),
    focusRequest,
    start,
    create,
    submit,
    cancel,
    leave,
    rename,
  };
}
