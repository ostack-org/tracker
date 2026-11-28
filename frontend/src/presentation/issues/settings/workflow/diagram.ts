// What the canvas hands its node and edge components, beyond Vue Flow's own.
import type { Tone } from '@/shared/ui';

export interface StatusNodeData {
  name: string;
  tone: Tone;
  selected: boolean;
  initial: boolean;
  /** Transitions open from every status into this one. */
  openFromAny: { index: number; name: string; selected: boolean }[];
  selectTransition: (index: number) => void;
}

export interface TransitionEdgeData {
  index: number;
  name: string;
  /** Rules on the transition, for a hint on its label. */
  rules: number;
  /** Lane among lines joining the same statuses, counted from the middle. */
  lane: number;
  /** Whether the line runs against the id order of its two statuses. */
  reversed: boolean;
  selected: boolean;
  select: () => void;
}
