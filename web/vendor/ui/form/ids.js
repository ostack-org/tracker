// @ts-check
// Unique ids for tying a label to its control within a page.
let count = 0;

/** @param {string} prefix */
export const uid = (prefix) => `${prefix}-${++count}`;
