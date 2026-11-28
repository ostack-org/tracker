// What a board's columns and swimlanes share.
import { inject, provide, type InjectionKey } from 'vue';
import type { AgentRun } from '@/domain/agents';
import type { Card, Field } from '@/domain/issues';
import type { CardDrag } from '../useCardDrag';

export interface BoardContext {
  drag: CardDrag;
  canEdit: () => boolean;
  cardProps: () => { fields?: string[]; custom: Field[] };
  /** Drop onto a column's cards, as shown in the list that received the drop. */
  drop: (column: string, shown: Card[]) => void;
  open: (key: string) => void;
  /** The coding agent's run a card shows, if any. */
  agentRun: (key: string) => AgentRun | null;
}
const key: InjectionKey<BoardContext> = Symbol('board');
export const provideBoard = (context: BoardContext) => provide(key, context);
export const useBoardContext = () => inject(key)!;
