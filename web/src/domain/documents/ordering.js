// @ts-check
// Positions are spaced numbers; a move takes the midpoint of its new neighbours.
// A drop target is 'doc:<id>' (insert before), 'end:<group|none>' or
// 'group:<id|end>' (before that group).

/**
 * @typedef {import('./types.js').DocGroup} DocGroup
 * @typedef {import('./types.js').DocSummary} DocSummary
 * @typedef {{ kind: 'doc', id: string } | { kind: 'group', id: string }} DragItem
 */

/** @param {number} [a] @param {number} [b] */
export const between = (a, b) =>
  a == null && b == null ? 1024 : a == null ? /** @type {number} */ (b) - 1024 : b == null ? a + 1024 : (a + b) / 2;

/** Whether a target takes the dragged item: groups drop before groups, documents elsewhere. @param {string} target @param {DragItem} item */
export const accepts = (target, item) => (item.kind === 'group') === target.startsWith('group:');

/** @template {{ position: number }} T @param {T[]} list */
export const byPosition = (list) => list.sort((a, b) => a.position - b.position);

/**
 * Where a document dropped on a target goes, or null when it stays put.
 * @param {DocSummary[]} docs
 * @param {string} id
 * @param {string} target
 * @returns {{ group_id: string | null, position: number } | null}
 */
export function documentDrop(docs, id, target) {
  const ref = target.split(':')[1] ?? '';
  /** @param {string | null} group */
  const listOf = (group) => docs.filter((d) => d.group_id === group && d.id !== id);
  if (target.startsWith('doc:')) {
    if (ref === id) return null;
    const before = /** @type {DocSummary} */ (docs.find((d) => d.id === ref));
    const list = listOf(before.group_id);
    const i = list.findIndex((d) => d.id === ref);
    return { group_id: before.group_id, position: between(list[i - 1]?.position, before.position) };
  }
  const group = ref === 'none' ? null : ref;
  return { group_id: group, position: between(listOf(group).at(-1)?.position, undefined) };
}

/**
 * A dropped group's new position, or null when it stays put.
 * @param {DocGroup[]} groups
 * @param {string} id
 * @param {string} target
 * @returns {number | null}
 */
export function groupDrop(groups, id, target) {
  const ref = target.slice('group:'.length);
  if (ref === id) return null;
  const list = groups.filter((g) => g.id !== id);
  const i = ref === 'end' ? list.length : list.findIndex((g) => g.id === ref);
  return between(list[i - 1]?.position, list[i]?.position);
}

/**
 * The drop target that moves an item one place up (-1) or down (1) among its
 * siblings, or null at the end of the list: what a keyboard does instead of a drag.
 * @param {DocSummary[]} docs
 * @param {DocGroup[]} groups
 * @param {DragItem} item
 * @param {-1 | 1} direction
 * @returns {string | null}
 */
export function shiftTarget(docs, groups, item, direction) {
  if (item.kind === 'group') {
    const list = byPosition([...groups]);
    const i = list.findIndex((g) => g.id === item.id);
    if (i < 0) return null;
    if (direction < 0) return i === 0 ? null : `group:${list[i - 1].id}`;
    if (i === list.length - 1) return null;
    return list[i + 2] ? `group:${list[i + 2].id}` : 'group:end';
  }
  const doc = docs.find((d) => d.id === item.id);
  if (!doc) return null;
  const list = byPosition(docs.filter((d) => d.group_id === doc.group_id));
  const i = list.findIndex((d) => d.id === item.id);
  if (direction < 0) return i === 0 ? null : `doc:${list[i - 1].id}`;
  if (i === list.length - 1) return null;
  return list[i + 2] ? `doc:${list[i + 2].id}` : `end:${doc.group_id ?? 'none'}`;
}

/** @param {DocSummary} d @param {string} query */
export const matchTitle = (d, query) => {
  const t = query.trim().toLowerCase();
  return !t || (d.title || 'untitled').toLowerCase().includes(t);
};
