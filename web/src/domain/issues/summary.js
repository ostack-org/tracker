// @ts-check
// The numbers behind a space's summary page.
import { DAY_MS } from '../../shared/lib/format.js';
import { categoryOrder } from './status.js';
import { priorityOrder } from './priority.js';
/**
 * @typedef {import('./types.js').Card} Card
 * @typedef {import('./types.js').Category} Category
 * @typedef {{ name: string, category: Category, n: number }} StatusCount
 */

/**
 * @param {Card[]} cards
 * @param {number} now
 */
export function recentActivity(cards, now) {
  const weekAgo = now - 7 * DAY_MS;
  const since = (/** @type {string | null} */ d) => !!d && new Date(d).getTime() >= weekAgo;
  return {
    completed: cards.filter((c) => c.status.category === 'done' && since(c.resolved_at)).length,
    updated: cards.filter((c) => since(c.updated_at)).length,
    created: cards.filter((c) => since(c.created_at)).length,
  };
}

/**
 * Counts by status, to do first and the biggest first within a category.
 * @param {Card[]} cards
 * @returns {StatusCount[]}
 */
export function countByStatus(cards) {
  /** @type {Map<string, StatusCount>} */
  const m = new Map();
  for (const c of cards) {
    const s = m.get(c.status.name) ?? { name: c.status.name, category: c.status.category, n: 0 };
    s.n++;
    m.set(c.status.name, s);
  }
  return [...m.values()].sort((a, b) => categoryOrder[a.category] - categoryOrder[b.category] || b.n - a.n);
}

/** @param {Card[]} cards */
export function countByPriority(cards) {
  /** @type {Map<string, number>} */
  const m = new Map();
  for (const c of cards) m.set(c.priority ?? 'None', (m.get(c.priority ?? 'None') ?? 0) + 1);
  const names = [...priorityOrder.filter((p) => m.has(p)), ...[...m.keys()].filter((p) => !priorityOrder.includes(p))];
  return names.map((name) => ({ name, n: m.get(name) ?? 0 }));
}

/**
 * @template {{ n: number }} T
 * @param {Map<string, T>} rows
 * @param {number} total
 */
const shares = (rows, total) =>
  [...rows]
    .sort((a, b) => b[1].n - a[1].n)
    .map(([key, v]) => ({ key, ...v, pct: Math.round((100 * v.n) / (total || 1)) }));

/** @param {Card[]} cards */
export function shareByType(cards) {
  /** @type {Map<string, { n: number }>} */
  const m = new Map();
  for (const c of cards) m.set(c.type, { n: (m.get(c.type)?.n ?? 0) + 1 });
  return shares(m, cards.length);
}
/** @param {Card[]} cards */
export function shareByAssignee(cards) {
  /** @type {Map<string, { n: number, person: Card['assignee'] }>} */
  const m = new Map();
  for (const c of cards) {
    const k = c.assignee?.id ?? '';
    m.set(k, { n: (m.get(k)?.n ?? 0) + 1, person: c.assignee });
  }
  return shares(m, cards.length);
}
/** @param {Card[]} cards */
export function progressByParent(cards) {
  /** @type {Map<string, { title: string, done: number, prog: number, n: number }>} */
  const m = new Map();
  for (const c of cards) {
    if (c.hierarchy_level !== 0 || !c.parent) continue;
    const e = m.get(c.parent.key) ?? { title: c.parent.title, done: 0, prog: 0, n: 0 };
    e.n++;
    if (c.status.category === 'done') e.done++;
    else if (c.status.category === 'in_progress') e.prog++;
    m.set(c.parent.key, e);
  }
  return [...m].map(([key, e]) => ({ key, ...e }));
}
