// How a board arranges cards: columns, sub-task groups and assignee swimlanes.
import type { Card } from '@/domain/issues';
import type { BoardType, Column } from './types';

export type GroupBy = 'none' | 'subtask' | 'assignee';
export const groupLabels: Record<GroupBy, string> = {
  none: 'None',
  subtask: 'Subtask',
  assignee: 'Assignee',
};

/** Boards of other types are shown as a list. */
export const hasColumns = (type: BoardType) => type === 'kanban' || type === 'scrum';

export interface Group {
  parent: { key: string; title: string };
  type?: string;
  cards: Card[];
}
export interface ColumnCards {
  loose: Card[];
  groups: Group[];
  flat: Card[];
  count: number;
}

/** Each column lists loose cards, then sub-task groups under their parent. */
export function groupColumns(
  columns: Column[],
  visible: Card[],
  all: Card[],
  bySubtask: boolean,
): Record<string, ColumnCards> {
  const out: Record<string, ColumnCards> = {};
  const types = new Map(all.map((c) => [c.key, c.type]));
  for (const col of columns) {
    const mine = visible.filter((c) => c.column_id === col.id);
    const loose: Card[] = [],
      groups = new Map<string, Group>();
    for (const c of mine) {
      if (bySubtask && c.hierarchy_level < 0 && c.parent) {
        const g = groups.get(c.parent.key) ?? {
          parent: c.parent,
          type: types.get(c.parent.key),
          cards: [],
        };
        g.cards.push(c);
        groups.set(c.parent.key, g);
      } else loose.push(c);
    }
    const gs = [...groups.values()];
    // flat is the on-screen order, which drop positions are measured against.
    out[col.id] = {
      loose,
      groups: gs,
      flat: [...loose, ...gs.flatMap((g) => g.cards)],
      count: mine.length,
    };
  }
  return out;
}

export interface Lane {
  id: string;
  person: Card['assignee'];
  count: number;
}
const laneId = (c: Card) => c.assignee?.id ?? 'none';
/** One lane per assignee, unassigned last. */
export function assigneeLanes(cards: Card[]): Lane[] {
  const m = new Map<string, Lane>();
  for (const c of cards) {
    const id = laneId(c);
    const l = m.get(id) ?? { id, person: c.assignee, count: 0 };
    l.count++;
    m.set(id, l);
  }
  return [...m.values()].sort((a, b) =>
    a.id === 'none'
      ? 1
      : b.id === 'none'
        ? -1
        : a.person!.display_name.localeCompare(b.person!.display_name),
  );
}
export const inLane = (cards: Card[], lane: string) => cards.filter((c) => laneId(c) === lane);

const isDone = (col: Column) =>
  col.statuses.length > 0 && col.statuses.every((s) => s.category === 'done');
export const columnTone = (col: Column) =>
  isDone(col) ? 'done' : col.statuses.some((s) => s.category === 'in_progress') ? 'prog' : 'todo';
export const overLimit = (col: Column, count: number) => !!col.wip_max && count > col.wip_max;
