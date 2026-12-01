import type { Component } from 'vue';

/** A point on a welcome or onboarding screen. */
export interface Feature {
  icon: Component;
  text: string;
}
/** What an onboarding screen says beside its form. */
export interface Pitch {
  title: string;
  about: string;
  points: readonly Feature[];
}
