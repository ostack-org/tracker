// @ts-check
import { groupByPhrase, linkPhrases } from '@/domain/issues/links.js';
import { computed, signal } from '@ostack/core/reactive/index.js';
import { issueApi } from '@/infrastructure/api/issues/issueApi.js';
import { useLinkTypes, useSearch } from './queries.js';

/** @param {import('./useWorkItem.js').WorkItemContext} work */
export function useItemLinks(work) {
  const types = useLinkTypes(work.org);
  const links = work.queries.links;
  const adding = signal(false);
  const type = signal('blocks');
  const target = signal('');
  const candidates = useSearch(
    work.org,
    () => ({
      text: target().trim() || undefined,
      spaces: target().trim() ? undefined : [work.item()?.space ?? ''],
    }),
    20,
  );
  const add = work.command(() =>
    issueApi.addLink(work.org(), work.key(), type.peek(), target.peek().trim().toUpperCase()).then(() => {
      target.set('');
      adding.set(false);
    }),
  );
  const remove = work.command(/** @param {string} id */ (id) => issueApi.removeLink(work.org(), work.key(), id));
  return {
    links,
    adding,
    type,
    target,
    candidates,
    add,
    remove,
    phrases: computed(() => linkPhrases(types.data() ?? [])),
    groups: computed(() => groupByPhrase(links.data()?.links ?? [])),
    count: computed(() => (links.data()?.links.length ?? 0) + (links.data()?.remote_links.length ?? 0)),
  };
}
