// @ts-check
/** @typedef {import('./types.js').Category} Category */
/** @typedef {import('./types.js').PaletteColor} PaletteColor */

/** @type {Record<Category, string>} */
export const categoryLabels = {
  todo: 'To do',
  in_progress: 'In progress',
  done: 'Done',
};
/** @type {Record<Category, number>} */
export const categoryOrder = { todo: 0, in_progress: 1, done: 2 };

/**
 * The colour family a status category is shown in.
 * @param {Category | string | undefined} category
 * @returns {'done' | 'prog' | 'todo'}
 */
export const categoryTone = (category) =>
  category === 'done' ? 'done' : category === 'in_progress' ? 'prog' : 'todo';

/**
 * What a status is shown in: its own colour, or its category's.
 * @param {Category | string | undefined} category
 * @param {PaletteColor | null} [color]
 * @returns {PaletteColor | 'done' | 'prog' | 'todo'}
 */
export const statusTone = (category, color) => color ?? categoryTone(category);

/** @param {{ status: { category: Category } }[]} items */
export const countByCategory = (items) => ({
  todo: items.filter((c) => c.status.category === 'todo').length,
  prog: items.filter((c) => c.status.category === 'in_progress').length,
  done: items.filter((c) => c.status.category === 'done').length,
});
