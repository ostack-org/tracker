import { onMounted, ref } from 'vue';

/**
 * For dialogs: mounted hidden and shown on the next tick so the enter
 * transition runs; closing plays the leave transition first, after which the
 * dialog tells its parent.
 */
export function useEnterLeave() {
  const shown = ref(false);
  onMounted(() => (shown.value = true));
  const close = () => {
    shown.value = false;
  };
  return { shown, close };
}
