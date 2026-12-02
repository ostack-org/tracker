// @ts-check
// A board's settings while they are being edited.
import { layoutKeys } from '@/domain/issues/index.js';

/**
 * @typedef {{ key: number, name: string, statuses: string[], wip_min: number | null, wip_max: number | null }} ColumnDraft
 */
export const MAX_COLUMNS = 30;
export const MAX_CARD_FIELDS = 20;

/** @param {import('./types.js').Column[]} columns @returns {ColumnDraft[]} */
export const columnDrafts = (columns) =>
  columns.map((c, key) => ({
    key,
    name: c.name,
    statuses: c.statuses.map((s) => s.id),
    wip_min: c.wip_min,
    wip_max: c.wip_max,
  }));
/** @param {number} key @returns {ColumnDraft} */
export const newColumn = (key) => ({ key, name: 'New column', statuses: [], wip_min: null, wip_max: null });

/**
 * A status belongs to one column, so adding it here takes it from the others.
 * @param {ColumnDraft[]} columns
 * @param {ColumnDraft} to
 * @param {string} id
 */
export function mapStatus(columns, to, id) {
  columns.forEach((c) => (c.statuses = c.statuses.filter((s) => s !== id)));
  to.statuses.push(id);
}
/** @template T @param {T[]} list @param {number} i @param {number} j */
export function swap(list, i, j) {
  const t = /** @type {T} */ (list[i]);
  list[i] = /** @type {T} */ (list[j]);
  list[j] = t;
}
/** @template T @param {T[]} list @param {number} from @param {number} to */
export function reorder(list, from, to) {
  const [moved] = list.splice(from, 1);
  list.splice(to, 0, /** @type {T} */ (moved));
}
/** @param {ColumnDraft[]} columns */
export const columnsPayload = (columns) =>
  columns.map((c) => ({
    name: c.name.trim(),
    statuses: c.statuses,
    wip_min: c.wip_min || null,
    wip_max: c.wip_max || null,
  }));

/**
 * What a card can be asked to show.
 * @param {import('@/domain/issues/types.js').Field[]} custom
 */
export const cardFieldOptions = (custom) => [
  ...(['priority', 'parent', 'labels']).map((k) => ({ key: k, name: /** @type {Record<string, string>} */ (layoutKeys)[k] })),
  ...custom.filter((f) => f.type !== 'user').map((f) => ({ key: f.id, name: f.name })),
];
