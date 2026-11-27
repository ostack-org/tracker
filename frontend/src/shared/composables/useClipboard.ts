import { ref } from 'vue';

/** Copies text; `copied` is true for a moment afterwards. */
export function useCopyText() {
  const copied = ref(false);
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
    copied.value = true;
    setTimeout(() => (copied.value = false), 1500);
  }
  return { copied, copy };
}

/** Copies the page's link; `copied` is true for a moment afterwards. */
export function useCopyLink() {
  const { copied, copy } = useCopyText();
  return { copied, copy: () => copy(location.href) };
}
