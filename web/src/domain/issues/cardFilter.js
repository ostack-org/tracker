// @ts-check
// The board, backlog and list filters: text, assignees, types and parents.
/**
 * @typedef {import('./types.js').Card} Card
 * @typedef {import('./types.js').Person} Person
 * @typedef {{ text: string, assignees: string[], types: string[], parents: string[] }} CardFilter
 */

/** @returns {CardFilter} */
export const emptyFilter = () => ({ text: '', assignees: [], types: [], parents: [] });
/** @param {CardFilter} f */
export const isFiltering = (f) =>
  !!(f.text.trim() || f.assignees.length || f.types.length || f.parents.length);

/**
 * @param {Card} c
 * @param {CardFilter} f
 */
export function matchesFilter(c, f) {
  const q = f.text.trim().toLowerCase();
  if (q && !c.title.toLowerCase().includes(q) && !c.key.toLowerCase().includes(q)) return false;
  if (f.assignees.length && !f.assignees.includes(c.assignee?.id ?? 'none')) return false;
  if (f.types.length && !f.types.includes(c.type)) return false;
  if (f.parents.length && !(c.parent && f.parents.includes(c.parent.key))) return false;
  return true;
}

/**
 * @param {Card[]} cards
 * @returns {Person[]}
 */
export function assigneesOf(cards) {
  /** @type {Map<string, Person>} */
  const people = new Map();
  for (const c of cards) if (c.assignee) people.set(c.assignee.id, c.assignee);
  return [...people.values()].sort((a, b) => a.display_name.localeCompare(b.display_name));
}
/** @param {Card[]} cards */
export const typeOptionsOf = (cards) =>
  [...new Set(cards.map((c) => c.type))].sort().map((t) => ({ value: t, label: t }));
/** @param {Card[]} cards */
export function parentOptionsOf(cards) {
  /** @type {Map<string, string>} */
  const parents = new Map();
  for (const c of cards) if (c.parent && c.hierarchy_level >= 0) parents.set(c.parent.key, c.parent.title);
  return [...parents].map(([value, label]) => ({ value, label }));
}
