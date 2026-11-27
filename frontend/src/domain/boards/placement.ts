// Where a moved card lands, for the rank API and the optimistic update.
import type { Card } from '@/domain/issues';
import type { Backlog } from './types';

export interface Position {
  before?: string;
  after?: string;
}

/** The new neighbour of a card dropped at `index` of the list as shown. */
export function neighbours(cards: Card[], index: number): Position {
  if (cards[index]) return { before: cards[index]!.key };
  if (cards[index - 1]) return { after: cards[index - 1]!.key };
  return {};
}
export const staysPut = (cards: Card[], key: string, index: number) =>
  cards.findIndex((c) => c.key === key) === index;

export const without = (cards: Card[], key: string) => cards.filter((c) => c.key !== key);
/** The list with the card moved next to its new neighbour. */
export function place(cards: Card[], card: Card, pos: Position): Card[] {
  const out = without(cards, card.key),
    ref = pos.before ?? pos.after;
  let i = ref ? out.findIndex((c) => c.key === ref) : out.length;
  if (pos.after) i++;
  out.splice(i < 0 ? out.length : i, 0, card);
  return out;
}
/** The backlog after moving a card into the backlog or a sprint. */
export function moveInBacklog(old: Backlog, key: string, to: string, pos: Position): Backlog {
  const card = [...old.backlog, ...old.sprints.flatMap((s) => s.cards)].find((c) => c.key === key)!;
  const into = (cards: Card[], target: boolean) =>
    target ? place(cards, card, pos) : without(cards, key);
  return {
    ...old,
    backlog: into(old.backlog, to === 'backlog'),
    sprints: old.sprints.map((s) => ({ ...s, cards: into(s.cards, s.sprint.id === to) })),
  };
}
