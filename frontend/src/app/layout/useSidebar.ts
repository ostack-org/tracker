// The sidebar folds away; on small screens it starts folded.
import { ref, watch } from 'vue';
import { readStored, writeStored } from '@/shared/lib/storage';

const KEY = 'sidebar';

export function useSidebar() {
  const wide = window.innerWidth >= 900;
  const stored = wide ? readStored(KEY) : null;
  const open = ref(stored ? stored === 'open' : wide);
  watch(open, (v) => writeStored(KEY, v ? 'open' : 'closed'));
  return open;
}
