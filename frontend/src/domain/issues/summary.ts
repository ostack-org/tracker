// The numbers behind a space's summary page.
import { DAY_MS } from '@/shared/lib/format';
import { categoryOrder } from './status';
import { priorityOrder } from './priority';
import type { Card, Category } from './types';

export function recentActivity(cards: Card[], now: number) {
  const weekAgo = now - 7 * DAY_MS,
    weekAhead = now + 7 * DAY_MS;
  const since = (d: string | null) => !!d && new Date(d).getTime() >= weekAgo;
  const dueSoon = (c: Card) =>
    !!c.due_date &&
    c.status.category !== 'done' &&
    new Date(c.due_date).getTime() <= weekAhead &&
    new Date(c.due_date).getTime() >= now - DAY_MS;
  return {
    completed: cards.filter((c) => c.status.category === 'done' && since(c.resolved_at)).length,
    updated: cards.filter((c) => since(c.updated_at)).length,
    created: cards.filter((c) => since(c.created_at)).length,
    dueSoon: cards.filter(dueSoon).length,
  };
}

export interface StatusCount {
  name: string;
  category: Category;
  n: number;
}
/** Counts by status, to do first and the biggest first within a category. */
export function countByStatus(cards: Card[]): StatusCount[] {
  const m = new Map<string, StatusCount>();
  for (const c of cards) {
    const s = m.get(c.status.name) ?? { name: c.status.name, category: c.status.category, n: 0 };
    s.n++;
    m.set(c.status.name, s);
  }
  return [...m.values()].sort(
    (a, b) => categoryOrder[a.category] - categoryOrder[b.category] || b.n - a.n,
  );
}

export function countByPriority(cards: Card[]) {
  const m = new Map<string, number>();
  for (const c of cards) m.set(c.priority ?? 'None', (m.get(c.priority ?? 'None') ?? 0) + 1);
  const names = [
    ...priorityOrder.filter((p) => m.has(p)),
    ...[...m.keys()].filter((p) => !priorityOrder.includes(p)),
  ];
  return names.map((name) => ({ name, n: m.get(name) ?? 0 }));
}

const shares = <T extends { n: number }>(rows: Map<string, T>, total: number) =>
  [...rows]
    .sort((a, b) => b[1].n - a[1].n)
    .map(([key, v]) => ({ key, ...v, pct: Math.round((100 * v.n) / (total || 1)) }));

export function shareByType(cards: Card[]) {
  const m = new Map<string, { n: number }>();
  for (const c of cards) m.set(c.type, { n: (m.get(c.type)?.n ?? 0) + 1 });
  return shares(m, cards.length);
}
export function shareByAssignee(cards: Card[]) {
  const m = new Map<string, { n: number; person: Card['assignee'] }>();
  for (const c of cards) {
    const k = c.assignee?.id ?? '';
    m.set(k, { n: (m.get(k)?.n ?? 0) + 1, person: c.assignee });
  }
  return shares(m, cards.length);
}
export function progressByParent(cards: Card[]) {
  const m = new Map<string, { title: string; done: number; prog: number; n: number }>();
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
