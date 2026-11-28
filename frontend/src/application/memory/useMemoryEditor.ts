import { useQueryClient } from '@tanstack/vue-query';
import { ref, toValue, type MaybeRefOrGetter } from 'vue';
import { parseSources } from '@/domain/memory/memory';
import type { Memory, MemoryDraft } from '@/domain/memory/types';
import { memoryApi } from '@/infrastructure/api/memory/memoryApi';
import { memoryKey } from './queries';

/** Keeping, editing, promoting, approving and forgetting memory. */
export function useMemoryEditor(org: MaybeRefOrGetter<string>) {
  const qc = useQueryClient();
  const busy = ref(false);
  const error = ref('');
  const notice = ref('');

  async function attempt(fn: () => Promise<unknown>, failure: string) {
    busy.value = true;
    error.value = '';
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: memoryKey(toValue(org)) });
      return true;
    } catch (e) {
      error.value = e instanceof Error ? e.message : failure;
      return false;
    } finally {
      busy.value = false;
    }
  }

  const create = (d: MemoryDraft) =>
    attempt(async () => {
      const r = await memoryApi.create(toValue(org), {
        title: d.title,
        body: d.body,
        kind: d.kind,
        tier: d.tier,
        scope: d.scope,
        space: d.scope === 'space' ? d.space : '',
        sources: parseSources(d.sources),
      });
      notice.value = r.duplicate
        ? 'This was already remembered.'
        : r.conflicts?.length
          ? `It may contradict: ${r.conflicts.map((c) => `“${c.title}”`).join(', ')}. Forget whichever no longer holds.`
          : '';
    }, 'Could not remember this.');

  const save = (m: Memory, d: MemoryDraft) =>
    attempt(
      () =>
        memoryApi.update(toValue(org), m.id, {
          title: d.title,
          body: d.body,
          kind: d.kind,
          tier: d.tier,
        }),
      'Could not save the memory.',
    );

  const setTier = (m: Memory, tier: Memory['tier']) =>
    attempt(() => memoryApi.update(toValue(org), m.id, { tier }), 'Could not change the memory.');

  const forget = (m: Memory) =>
    attempt(() => memoryApi.remove(toValue(org), m.id), 'Could not forget the memory.');

  const approve = (m: Memory) =>
    attempt(() => memoryApi.approve(toValue(org), m.id), 'Could not approve the memory.');

  return { busy, error, notice, create, save, setTier, forget, approve };
}
