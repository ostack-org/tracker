// Search as you type: issue keys and title words.
import { ref, watch } from 'vue';
import type { Card } from '@/domain/issues/types';
import { issueApi } from '@/infrastructure/api/issues/issueApi';

export function useQuickSearch(org: () => string) {
  const query = ref(''),
    results = ref<Card[]>([]),
    active = ref(0);
  let seq = 0,
    timer: ReturnType<typeof setTimeout> | undefined;
  watch(query, (v) => {
    clearTimeout(timer);
    const text = v.trim();
    if (!text) {
      results.value = [];
      return;
    }
    timer = setTimeout(async () => {
      const n = ++seq;
      try {
        const r = await issueApi.search(org(), { criteria: { text }, limit: 8 });
        if (n === seq) {
          results.value = r.issues;
          active.value = 0;
        }
      } catch {
        if (n === seq) results.value = [];
      }
    }, 150);
  });
  const step = (by: number) => {
    active.value = Math.max(0, Math.min(active.value + by, results.value.length - 1));
  };
  return { query, results, active, step };
}
