// A board's settings while they are being edited.
import { layoutKeys, type Field } from '@/domain/issues';
import type { Column } from './types';

export interface ColumnDraft {
  key: number;
  name: string;
  statuses: string[];
  wip_min: number | null;
  wip_max: number | null;
}
export const MAX_COLUMNS = 30;
export const MAX_CARD_FIELDS = 20;

export const columnDrafts = (columns: Column[]): ColumnDraft[] =>
  columns.map((c, key) => ({
    key,
    name: c.name,
    statuses: c.statuses.map((s) => s.id),
    wip_min: c.wip_min,
    wip_max: c.wip_max,
  }));
export const newColumn = (key: number): ColumnDraft => ({
  key,
  name: 'New column',
  statuses: [],
  wip_min: null,
  wip_max: null,
});

/** A status belongs to one column, so adding it here takes it from the others. */
export function mapStatus(columns: ColumnDraft[], to: ColumnDraft, id: string) {
  columns.forEach((c) => (c.statuses = c.statuses.filter((s) => s !== id)));
  to.statuses.push(id);
}
export function swap<T>(list: T[], i: number, j: number) {
  const t = list[i]!;
  list[i] = list[j]!;
  list[j] = t;
}
export function reorder<T>(list: T[], from: number, to: number) {
  const [moved] = list.splice(from, 1);
  list.splice(to, 0, moved!);
}
export const columnsPayload = (columns: ColumnDraft[]) =>
  columns.map((c) => ({
    name: c.name.trim(),
    statuses: c.statuses,
    wip_min: c.wip_min || null,
    wip_max: c.wip_max || null,
  }));

/** What a card can be asked to show. */
export const cardFieldOptions = (custom: Field[]) => [
  ...(['priority', 'due_date', 'start_date', 'parent', 'labels'] as const).map((k) => ({
    key: k as string,
    name: layoutKeys[k] as string,
  })),
  ...custom.filter((f) => f.type !== 'user').map((f) => ({ key: f.id, name: f.name })),
];
