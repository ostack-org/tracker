import { reactive } from 'vue';

/** Which sections of a screen are open. */
export function useCollapse<K extends string>(initial: Record<K, boolean>) {
  const open = reactive({ ...initial }) as Record<K, boolean>;
  const toggle = (key: K) => {
    open[key] = !open[key];
  };
  return { open, toggle };
}
