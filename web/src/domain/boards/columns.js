// @ts-check
// How a board arranges cards: columns, sub-task groups and assignee swimlanes.

/**
 * @typedef {import('@/domain/issues/types.js').Card} Card
 * @typedef {import('./types.js').BoardType} BoardType
 * @typedef {import('./types.js').Column} Column
 * @typedef {'none' | 'subtask' | 'assignee'} GroupBy
 * @typedef {{ parent: { key: string, title: string }, type?: string, cards: Card[] }} Group
 * @typedef {{ loose: Card[], groups: Group[], flat: Card[], count: number }} ColumnCards
 * @typedef {{ id: string, person: Card['assignee'], count: number }} Lane
 */

/** @type {Record<GroupBy, string>} */
export const groupLabels = { none: 'None', subtask: 'Subtask', assignee: 'Assignee' };

/** Boards of other types are shown as a list. @param {BoardType} type */
export const hasColumns = (type) => type === 'kanban' || type === 'scrum';

/**
 * Each column lists loose cards, then sub-task groups under their parent.
 * @param {Column[]} columns
 * @param {Card[]} visible
 * @param {Card[]} all
 * @param {boolean} bySubtask
 * @returns {Record<string, ColumnCards>}
 */
export function groupColumns(columns, visible, all, bySubtask) {
  /** @type {Record<string, ColumnCards>} */
  const out = {};
  const types = new Map(all.map((c) => [c.key, c.type]));
  for (const col of columns) {
    const mine = visible.filter((c) => c.column_id === col.id);
    /** @type {Card[]} */
    const loose = [];
    /** @type {Map<string, Group>} */
    const groups = new Map();
    for (const c of mine) {
      if (bySubtask && c.hierarchy_level < 0 && c.parent) {
        const g = groups.get(c.parent.key) ?? { parent: c.parent, type: types.get(c.parent.key), cards: [] };
        g.cards.push(c);
        groups.set(c.parent.key, g);
      } else loose.push(c);
    }
    const gs = [...groups.values()];
    // flat is the on-screen order, which drop positions are measured against.
    out[col.id] = { loose, groups: gs, flat: [...loose, ...gs.flatMap((g) => g.cards)], count: mine.length };
  }
  return out;
}

/** @param {Card} c */
const laneId = (c) => c.assignee?.id ?? 'none';

/**
 * One lane per assignee, unassigned last.
 * @param {Card[]} cards
 * @returns {Lane[]}
 */
export function assigneeLanes(cards) {
  /** @type {Map<string, Lane>} */
  const m = new Map();
  for (const c of cards) {
    const id = laneId(c);
    const l = m.get(id) ?? { id, person: c.assignee, count: 0 };
    l.count++;
    m.set(id, l);
  }
  return [...m.values()].sort((a, b) =>
    a.id === 'none' ? 1 : b.id === 'none' ? -1 : /** @type {any} */ (a.person).display_name.localeCompare(/** @type {any} */ (b.person).display_name),
  );
}
/** @param {Card[]} cards @param {string} lane */
export const inLane = (cards, lane) => cards.filter((c) => laneId(c) === lane);

/** @param {Column} col */
const isDone = (col) => col.statuses.length > 0 && col.statuses.every((s) => s.category === 'done');
/** @param {Column} col */
export const columnTone = (col) => (isDone(col) ? 'done' : col.statuses.some((s) => s.category === 'in_progress') ? 'prog' : 'todo');
/** @param {Column} col @param {number} count */
export const overLimit = (col, count) => !!col.wip_max && count > col.wip_max;
