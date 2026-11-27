import { ref } from 'vue';

/** Copies the page's link; `copied` is true for a moment afterwards. */
export function useCopyLink() {
  const copied = ref(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.href);
    } catch {
      return;
    }
    copied.value = true;
    setTimeout(() => (copied.value = false), 1500);
  }
  return { copied, copy };
}
