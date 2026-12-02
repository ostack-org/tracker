// @ts-check

/** @typedef {'none' | 'view' | 'edit' | 'admin'} Level */

/** @type {Level[]} */
const order = ['none', 'view', 'edit', 'admin'];

/**
 * Whether a permission reaches the needed level.
 * @param {Level | undefined} have
 * @param {Level} need
 */
export const atLeast = (have, need) => order.indexOf(have ?? 'none') >= order.indexOf(need);
