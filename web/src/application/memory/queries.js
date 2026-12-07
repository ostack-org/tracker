// @ts-check
import { read } from '@ostack/core/reactive/index.js';
import { query } from '@ostack/core/query/index.js';
import { memoryApi } from '@/infrastructure/api/memory/memoryApi.js';

/** @param {string} org */
export const memoryKey = (org) => ['memories', org];

/**
 * @param {import('@ostack/core/reactive/signals.js').MaybeGetter<string>} org
 * @param {import('@ostack/core/reactive/signals.js').MaybeGetter<import('@/domain/memory/types.js').MemoryFilter>} filter
 */
export function useMemories(org, filter) {
  return query({
    key: () => [...memoryKey(read(org)), { ...read(filter) }],
    fn: () => memoryApi.list(read(org), read(filter)),
    keepPrevious: true,
  });
}
