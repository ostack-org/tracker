// @ts-check
import { signal } from '@ostack/core/reactive/signals.js';

/** Copies text; copied is true for a moment afterwards. */
export function useCopyText() {
  const copied = signal(false);
  /** @param {string} text */
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
    copied.set(true);
    setTimeout(() => copied.set(false), 1500);
  }
  return { copied, copy };
}

/** Copies the page's link; copied is true for a moment afterwards. */
export function useCopyLink() {
  const { copied, copy } = useCopyText();
  return { copied, copy: () => copy(location.href) };
}
