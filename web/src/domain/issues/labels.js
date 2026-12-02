// @ts-check
/**
 * Labels are single words; spaces become hyphens.
 * @param {string} text
 */
export const normalizeLabel = (text) => text.trim().replace(/\s+/g, '-');
/** @param {string} text */
export const splitLabels = (text) => text.split(/[\s,]+/).filter(Boolean);
