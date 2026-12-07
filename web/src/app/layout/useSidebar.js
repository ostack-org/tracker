// @ts-check
// The sidebar folds away; on small screens it starts folded.
import { signal, watch } from '@ostack/core/reactive/index.js';
import { readStored, writeStored } from '@ostack/ui/lib/storage.js';

const KEY = 'sidebar';

export function useSidebar() {
  const wide = window.innerWidth >= 900;
  const stored = wide ? readStored(KEY) : null;
  const open = signal(stored ? stored === 'open' : wide);
  watch(open, (v) => writeStored(KEY, v ? 'open' : 'closed'));
  return open;
}
