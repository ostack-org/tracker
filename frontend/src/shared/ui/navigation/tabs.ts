import type { Component } from 'vue';

export interface Tab<K extends string = string> {
  key: K;
  label: string;
  icon?: Component;
  count?: number;
}
export interface LinkTab {
  to: string;
  label: string;
  icon: Component;
  active: boolean;
}
