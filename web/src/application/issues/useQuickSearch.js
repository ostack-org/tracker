// @ts-check
// Search as you type: issue keys and title words.
import { onCleanup, signal, watch } from '@ostack/core/reactive/index.js';
import { issueApi } from '@/infrastructure/api/issues/issueApi.js';

/** @param {() => string} org */
export function useQuickSearch(org) {
  const query = signal('');
  const results = signal(/** @type {import('@/domain/issues/types.js').Card[]} */ ([]));
  const active = signal(0);
  let seq = 0;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  watch(query, (v) => {
    clearTimeout(timer);
    const text = v.trim();
    if (!text) {
      results.set([]);
      return;
    }
    timer = setTimeout(async () => {
      const n = ++seq;
      try {
        const r = await issueApi.search(org(), { criteria: { text }, limit: 8 });
        if (n === seq) {
          results.set(r.issues);
          active.set(0);
        }
      } catch {
        if (n === seq) results.set([]);
      }
    }, 150);
  });
  onCleanup(() => clearTimeout(timer));
  /** @param {number} by */
  const step = (by) => active.set(Math.max(0, Math.min(active.peek() + by, results.peek().length - 1)));
  return { query, results, active, step };
}
