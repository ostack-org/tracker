// The chosen theme, or "system" to follow the device. Stored per browser; the
// resolved theme is set as data-theme on <html>. public/theme-boot.js does the
// same before first paint.
import { ref, watch } from 'vue';
import { readStored, writeStored } from '@/shared/lib/storage';
import { themes } from './registry';

export const SYSTEM = 'system';
const KEY = 'theme';
const prefersDark = window.matchMedia('(prefers-color-scheme: dark)');

function read() {
  const stored = readStored(KEY);
  return themes.some((t) => t.id === stored) ? stored! : SYSTEM;
}
const preference = ref(read());

function apply() {
  const system = prefersDark.matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = preference.value === SYSTEM ? system : preference.value;
}
apply();
prefersDark.addEventListener('change', apply);
watch(preference, (p) => {
  writeStored(KEY, p === SYSTEM ? null : p);
  apply();
});

export const useTheme = () => ({ preference, themes });
