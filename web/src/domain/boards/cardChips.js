// @ts-check
// The small chips under a card's title, in the order the board chose.
import { formatFieldValue } from '@/domain/issues/index.js';

/**
 * @typedef {object} Chip
 * @property {string} key
 * @property {'priority' | 'parent' | 'labels' | 'text'} kind
 * @property {string} [text]
 * @property {string} [title]
 * @property {string[]} [labels]
 */
export const defaultCardFields = ['priority', 'parent'];

/**
 * @param {import('@/domain/issues/types.js').Card} c
 * @param {string[]} fields
 * @param {import('@/domain/issues/types.js').Field[]} custom
 * @param {boolean} showParent
 * @returns {Chip[]}
 */
export function cardChips(c, fields, custom, showParent) {
  return fields.flatMap((k) => {
    if (k === 'priority') return c.priority ? [{ key: k, kind: 'priority' }] : [];
    if (k === 'parent') return showParent && c.parent ? [{ key: k, kind: 'parent' }] : [];
    if (k === 'labels') return c.labels?.length ? [{ key: k, kind: 'labels', labels: c.labels }] : [];
    const f = custom.find((x) => x.id === k);
    const t = f && formatFieldValue(f, c.fields?.[k]);
    return f && t ? [{ key: k, kind: 'text', text: t, title: f.name }] : [];
  });
}
