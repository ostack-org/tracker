// @ts-check
import { signal } from '@ostack/core/reactive/signals.js';

/**
 * Which sections of a screen are open: open(key) reads, toggle(key) flips, set(key, value) sets.
 * @template {string} K
 * @param {Record<K, boolean>} initial
 */
export function useCollapse(initial) {
  const state = signal({ ...initial });
  /** @param {K} key */
  const open = (key) => state()[key];
  /** @param {K} key */
  const toggle = (key) => state.update((s) => ({ ...s, [key]: !s[key] }));
  /** @param {K} key @param {boolean} value */
  const set = (key, value) => state.update((s) => ({ ...s, [key]: value }));
  return { open, toggle, set };
}
