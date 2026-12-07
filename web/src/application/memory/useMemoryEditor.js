// @ts-check
// Keeping, editing, promoting, approving and forgetting memory.
import { read, signal } from '@ostack/core/reactive/index.js';
import { invalidate } from '@ostack/core/query/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { parseSources } from '@/domain/memory/memory.js';
import { memoryApi } from '@/infrastructure/api/memory/memoryApi.js';
import { memoryKey } from './queries.js';

/**
 * @typedef {import('@/domain/memory/types.js').Memory} Memory
 * @typedef {import('@/domain/memory/types.js').MemoryDraft} MemoryDraft
 */

/** @param {import('@ostack/core/reactive/signals.js').MaybeGetter<string>} org */
export function useMemoryEditor(org) {
  const busy = signal(false);
  const error = signal('');
  const notice = signal('');

  /** @param {() => Promise<unknown>} fn @param {string} failure */
  async function attempt(fn, failure) {
    busy.set(true);
    error.set('');
    try {
      await fn();
      await invalidate(memoryKey(read(org)));
      return true;
    } catch (e) {
      error.set(errorMessage(e, failure));
      return false;
    } finally {
      busy.set(false);
    }
  }

  return {
    busy,
    error,
    notice,
    /** @param {MemoryDraft} d */
    create: (d) =>
      attempt(async () => {
        const r = await memoryApi.create(read(org), {
          title: d.title,
          body: d.body,
          kind: d.kind,
          tier: d.tier,
          scope: d.scope,
          space: d.scope === 'space' ? d.space : '',
          sources: parseSources(d.sources),
        });
        notice.set(
          r.duplicate
            ? 'This was already remembered.'
            : r.conflicts?.length
              ? `It may contradict: ${r.conflicts.map((c) => `“${c.title}”`).join(', ')}. Forget whichever no longer holds.`
              : '',
        );
      }, 'Could not remember this.'),
    /** @param {Memory} m @param {MemoryDraft} d */
    save: (m, d) =>
      attempt(
        () => memoryApi.update(read(org), m.id, { title: d.title, body: d.body, kind: d.kind, tier: d.tier }),
        'Could not save the memory.',
      ),
    /** @param {Memory} m @param {Memory['tier']} tier */
    setTier: (m, tier) => attempt(() => memoryApi.update(read(org), m.id, { tier }), 'Could not change the memory.'),
    /** @param {Memory} m */
    forget: (m) => attempt(() => memoryApi.remove(read(org), m.id), 'Could not forget the memory.'),
    /** @param {Memory} m */
    approve: (m) => attempt(() => memoryApi.approve(read(org), m.id), 'Could not approve the memory.'),
  };
}
