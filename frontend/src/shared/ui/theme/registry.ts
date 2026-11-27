import { Moon, Sun } from 'lucide-vue-next';
import type { Component } from 'vue';

export interface ThemeDefinition {
  id: string;
  label: string;
  icon: Component;
}

/** Every theme the app offers. The theme menu is built from this list. */
export const themes: ThemeDefinition[] = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
];
