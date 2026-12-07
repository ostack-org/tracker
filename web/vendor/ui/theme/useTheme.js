// @ts-check
// The chosen theme, or "system" to follow the device. Stored per browser; the
// resolved theme is set as data-theme on <html>. public/theme-boot.js does the
// same before first paint.
import { readStored, writeStored } from '../lib/storage.js';
import { signal, watch } from '@ostack/core/reactive/signals.js';
import { themes } from './registry.js';

export const SYSTEM = 'system';
const KEY = 'theme';
const prefersDark = window.matchMedia('(prefers-color-scheme: dark)');

function read() {
  const stored = readStored(KEY);
  return stored && themes.some((t) => t.id === stored) ? stored : SYSTEM;
}
const preference = signal(read());

function apply() {
  const system = prefersDark.matches ? 'dark' : 'light';
  const p = preference.peek();
  document.documentElement.dataset.theme = p === SYSTEM ? system : p;
}
apply();
prefersDark.addEventListener('change', apply);
watch(preference, (p) => {
  writeStored(KEY, p === SYSTEM ? null : p);
  apply();
});

export const useTheme = () => ({ preference, themes });
