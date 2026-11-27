import { computed, ref } from 'vue';
import { groupByPhrase, linkPhrases } from '@/domain/issues/links';
import { issueApi } from '@/infrastructure/api/issues/issueApi';
import { useLinkTypes, useSearch } from './queries';
import type { WorkItemContext } from './useWorkItem';

export function useItemLinks(work: WorkItemContext) {
  const types = useLinkTypes(work.org);
  const links = work.queries.links;
  const adding = ref(false),
    type = ref('blocks'),
    target = ref('');
  const candidates = useSearch(
    work.org,
    () => ({
      text: target.value.trim() || undefined,
      spaces: target.value.trim() ? undefined : [work.item.value?.space ?? ''],
    }),
    20,
  );
  const add = work.command(() =>
    issueApi
      .addLink(work.org(), work.key(), type.value, target.value.trim().toUpperCase())
      .then(() => {
        target.value = '';
        adding.value = false;
      }),
  );
  const remove = work.command((id: string) => issueApi.removeLink(work.org(), work.key(), id));
  return {
    links,
    adding,
    type,
    target,
    candidates,
    add,
    remove,
    phrases: computed(() => linkPhrases(types.data.value ?? [])),
    groups: computed(() => groupByPhrase(links.data.value?.links ?? [])),
    count: computed(
      () => (links.data.value?.links.length ?? 0) + (links.data.value?.remote_links.length ?? 0),
    ),
  };
}
