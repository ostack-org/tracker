import type { Category } from './types';

export const categoryLabels: Record<Category, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  done: 'Done',
};
export const categoryOrder: Record<Category, number> = { todo: 0, in_progress: 1, done: 2 };
/** The colour family a status category is shown in. */
export const categoryTone = (category: Category | string | undefined) =>
  category === 'done' ? 'done' : category === 'in_progress' ? 'prog' : 'todo';
export const countByCategory = (items: { status: { category: Category } }[]) => ({
  todo: items.filter((c) => c.status.category === 'todo').length,
  prog: items.filter((c) => c.status.category === 'in_progress').length,
  done: items.filter((c) => c.status.category === 'done').length,
});
