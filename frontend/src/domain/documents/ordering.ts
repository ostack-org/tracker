// Positions are spaced numbers; a move takes the midpoint of its new neighbours.
// A drop target is 'doc:<id>' (insert before), 'end:<group|none>' or
// 'group:<id|end>' (before that group).
import type { DocGroup, DocSummary } from './types';

export type DragItem = { kind: 'doc'; id: string } | { kind: 'group'; id: string };

export const between = (a?: number, b?: number) =>
  a == null && b == null ? 1024 : a == null ? b! - 1024 : b == null ? a + 1024 : (a + b) / 2;
export const accepts = (target: string, item: DragItem) =>
  (item.kind === 'group') === target.startsWith('group:');
export const byPosition = <T extends { position: number }>(list: T[]) =>
  list.sort((a, b) => a.position - b.position);

/** Where a document dropped on a target goes, or null when it stays put. */
export function documentDrop(
  docs: DocSummary[],
  id: string,
  target: string,
): { group_id: string | null; position: number } | null {
  const [, ref] = target.split(':') as [string, string];
  const listOf = (group: string | null) => docs.filter((d) => d.group_id === group && d.id !== id);
  if (target.startsWith('doc:')) {
    if (ref === id) return null;
    const before = docs.find((d) => d.id === ref)!;
    const list = listOf(before.group_id),
      i = list.findIndex((d) => d.id === ref);
    return { group_id: before.group_id, position: between(list[i - 1]?.position, before.position) };
  }
  const group = ref === 'none' ? null : ref;
  return { group_id: group, position: between(listOf(group).at(-1)?.position, undefined) };
}
/** A dropped group's new position, or null when it stays put. */
export function groupDrop(groups: DocGroup[], id: string, target: string): number | null {
  const ref = target.slice('group:'.length);
  if (ref === id) return null;
  const list = groups.filter((g) => g.id !== id);
  const i = ref === 'end' ? list.length : list.findIndex((g) => g.id === ref);
  return between(list[i - 1]?.position, list[i]?.position);
}
export const matchTitle = (d: DocSummary, query: string) => {
  const t = query.trim().toLowerCase();
  return !t || (d.title || 'untitled').toLowerCase().includes(t);
};
