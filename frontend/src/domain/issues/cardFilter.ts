// The board, backlog and list filters: text, assignees, types and parents.
import type { Card, Person } from './types';

export interface CardFilter {
  text: string;
  assignees: string[];
  types: string[];
  parents: string[];
}
export const emptyFilter = (): CardFilter => ({ text: '', assignees: [], types: [], parents: [] });
export const isFiltering = (f: CardFilter) =>
  !!(f.text.trim() || f.assignees.length || f.types.length || f.parents.length);

export function matchesFilter(c: Card, f: CardFilter): boolean {
  const q = f.text.trim().toLowerCase();
  if (q && !c.title.toLowerCase().includes(q) && !c.key.toLowerCase().includes(q)) return false;
  if (f.assignees.length && !f.assignees.includes(c.assignee?.id ?? 'none')) return false;
  if (f.types.length && !f.types.includes(c.type)) return false;
  if (f.parents.length && !(c.parent && f.parents.includes(c.parent.key))) return false;
  return true;
}

export function assigneesOf(cards: Card[]): Person[] {
  const people = new Map<string, Person>();
  for (const c of cards) if (c.assignee) people.set(c.assignee.id, c.assignee);
  return [...people.values()].sort((a, b) => a.display_name.localeCompare(b.display_name));
}
export const typeOptionsOf = (cards: Card[]) =>
  [...new Set(cards.map((c) => c.type))].sort().map((t) => ({ value: t, label: t }));
export function parentOptionsOf(cards: Card[]) {
  const parents = new Map<string, string>();
  for (const c of cards)
    if (c.parent && c.hierarchy_level >= 0) parents.set(c.parent.key, c.parent.title);
  return [...parents].map(([value, label]) => ({ value, label }));
}
