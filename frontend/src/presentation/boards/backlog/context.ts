import { inject, provide, type InjectionKey } from 'vue';
import type { useBacklogPlan } from '@/application/boards/useBacklogPlan';
import type { useQuickAdd } from '@/application/boards/useQuickAdd';
import type { useSprintForm } from '@/application/boards/useSprintForm';
import type { CardDrag } from '../useCardDrag';

export interface BacklogContext {
  org: () => string;
  boardLink: () => string;
  plan: ReturnType<typeof useBacklogPlan>;
  drag: CardDrag;
  quick: ReturnType<typeof useQuickAdd>;
  sprintForm: ReturnType<typeof useSprintForm>;
  collapsed: Record<string, boolean>;
  drop: (list: string) => void;
  open: (key: string) => void;
}
const key: InjectionKey<BacklogContext> = Symbol('backlog');
export const provideBacklog = (context: BacklogContext) => provide(key, context);
export const useBacklogContext = () => inject(key)!;
