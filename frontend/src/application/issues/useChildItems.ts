// Children are added inline: type a summary, Enter creates it and keeps the
// field open for the next one; Esc or leaving it empty closes it.
import { useMutation } from '@tanstack/vue-query';
import { computed, ref, watch } from 'vue';
import { canHaveChildren, childKind } from '@/domain/issues/hierarchy';
import { issueApi } from '@/infrastructure/api/issues/issueApi';
import type { WorkItemContext } from './useWorkItem';

export function useChildItems(work: WorkItemContext) {
  const children = computed(() => work.item.value?.children ?? []);
  const donePct = computed(() => {
    const done = children.value.filter((c) => c.status_category === 'done').length;
    return children.value.length ? Math.round((100 * done) / children.value.length) : 0;
  });
  const kind = computed(() => childKind(work.item.value, work.config.data.value?.issue_types));
  const allowed = computed(() => !!work.item.value && canHaveChildren(work.item.value));

  const adding = ref(false),
    draft = ref('');
  /** Bumped each time the field should take the cursor. */
  const focusRequest = ref(0);
  const start = () => {
    adding.value = true;
    focusRequest.value++;
  };
  const create = useMutation({
    mutationFn: (title: string) =>
      issueApi.create(work.org(), work.item.value!.space, {
        title,
        type: kind.value.type,
        parent: work.item.value!.key,
      }),
    onSuccess: work.succeed,
    onError: (e, title) => {
      if (!draft.value) draft.value = title;
      work.fail(e);
    },
  });
  function submit() {
    const t = draft.value.trim();
    if (!t || create.isPending.value) return;
    draft.value = '';
    create.mutate(t);
  }
  const cancel = () => {
    draft.value = '';
    adding.value = false;
  };
  const leave = () => {
    if (!draft.value.trim()) adding.value = false;
  };
  watch(work.key, cancel);
  return {
    children,
    donePct,
    kind,
    allowed,
    adding,
    draft,
    focusRequest,
    start,
    create,
    submit,
    cancel,
    leave,
  };
}
